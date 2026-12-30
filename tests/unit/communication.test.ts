import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { observeSteps } from '@/client/dsh/stepProgress'
import { observeToolResults, readToolTurn } from '@/client/dsh/toolTurn'
import { createSessionStore } from '@/client/dsh/session'
import { currentTask } from '@/host/task'
import type { SessionLogOffset } from '@deepseek-ai/dsh-session/types'
import type { ClientContext } from '@/types/dsh/client'
import type { EventEntry, EventSource, RunEvent } from '@/types/dsh/events'

const id = '728c82c9-2e64-4eb8-a951-67f5aa412f31'
const event = (type: string, data: RunEvent['data'] = {}) => ({
  event: { type, data },
})
const user = (rpcId: string, text = '[CaseRelay ' + id + '] [drafts]') =>
  event('user/message', {
    source: { kind: 'user', rpcId },
    content: [{ type: 'text', text }],
  })
const receipt = event('tool/ptc-dispatch', {
  name: 'drafts',
  meta: { caserelayDrafts: { runId: id } },
})
const read = (entries: readonly EventEntry[]) =>
  readToolTurn(entries, id, 'drafts', 'caserelayDrafts', 'rpc')
const chunk = event('assistant/live-chunk')

test('bind only to the admitted RPC and validate the tool and run independently', () => {
  const admitted = user('rpc', 'updated prompt')
  assert.equal(read([user('other'), receipt]), undefined)
  assert.equal(read([admitted, receipt])?.status, 'submitted')
  assert.equal(
    read([
      admitted,
      event('tool/result', { name: 'other', meta: receipt.event.data.meta }),
    ])?.status,
    'running',
  )
  assert.equal(
    read([
      admitted,
      event('tool/result', { meta: { caserelayDrafts: { runId: 'other' } } }),
    ])?.status,
    'running',
  )
  assert.equal(
    read([
      admitted,
      event('turn/end', { reason: { kind: 'completed' } }),
      receipt,
    ])?.status,
    'unknown',
  )
})

test('observe initial, missed and replaced windows, skip streaming text and unsubscribe on receipt', () => {
  const subscribers = new Set<() => void>()
  let snapshot: ReturnType<EventSource['getSnapshot']> = {
    entries: [user('rpc'), chunk],
    revision: 3,
    change: { kind: 'append', entries: [chunk] },
  }
  const events: EventSource = {
    subscribe(fn) {
      subscribers.add(fn)
      return () => subscribers.delete(fn)
    },
    getSnapshot: () => snapshot,
  }
  const statuses: string[] = []
  function update(
    revision: number,
    entries: EventEntry[],
    change = snapshot.change,
  ) {
    snapshot = { revision, entries, change }
    subscribers.forEach((fn) => fn())
  }
  const off = observeToolResults(events, (entries) => {
    const status = read(entries)?.status
    statuses.push(status ?? 'queued')
    return status === 'submitted'
  })
  update(4, [user('rpc'), chunk, chunk])
  update(5, [], { kind: 'replace' })
  update(6, [user('rpc')], { kind: 'append', entries: [user('rpc')] })
  update(8, [user('rpc'), receipt, chunk], { kind: 'append', entries: [chunk] })
  assert.deepEqual(statuses, ['running', 'queued', 'running', 'submitted'])
  assert.equal(subscribers.size, 0)
  off()
  observeToolResults(events, (entries) => read(entries)?.status === 'submitted')
  assert.equal(subscribers.size, 0)
})

test('abandon optimistic echo on a rejected prompt', async () => {
  let abandoned = 0
  const binding = {
    session: {
      beginSubmission: () => ({
        requestId: 'rpc',
        abandon() {
          abandoned++
        },
      }),
      prompt: async () => ({ ok: false, error: { message: 'rejected' } }),
    },
  }
  const session = createSessionStore({
    sessions: {
      list: {
        getSnapshot: () => ({
          byId: { s: { id: 's', retainedBy: { mainView: 1 } } },
        }),
      },
      binding: () => binding,
    },
    remote: {},
  } as unknown as ClientContext).check('s')!
  await assert.rejects(session.send('test'), /rejected/)
  assert.equal(abandoned, 1)
})

test('同一会话按顺序上传原文件，回显元数据，提示只携带回执', async () => {
  const files = [
    new File(['需求'], 'input.md'),
    new File(['清单'], 'tests.txt'),
  ]
  const refs = files.map((file, i) => ({
    attachmentId: 'digest-' + i,
    name: file.name,
    bytes: file.size,
  }))
  let active = true
  let fail = false
  let switchSession = false
  let sent = 0
  let uploads = 0
  const binding = {
    session: {
      sessionId: 's',
      beginSubmission(input: unknown) {
        assert.deepEqual(input, {
          mode: 'queue',
          text: '草稿',
          attachments: refs.map((value) => ({ type: 'file', value })),
        })
        return { requestId: 'rpc', abandon: () => assert.fail() }
      },
      async prompt(
        parts: unknown,
        mode: string,
        signal: unknown,
        request: string,
      ) {
        sent++
        assert.equal(mode, 'queue')
        assert.equal(request, 'rpc')
        assert.deepEqual(parts, [
          { type: 'text', text: '草稿' },
          { type: 'file', receiptId: 'receipt-0' },
          { type: 'file', receiptId: 'receipt-1' },
        ])
        return { ok: true }
      },
    },
  }
  const session = createSessionStore({
    fileUpload: {
      async upload(sessionId: string, file: File, name: string) {
        assert.equal(sessionId, 's')
        assert.equal(name, file.name)
        const i = files.indexOf(file)
        assert.equal(i, uploads++)
        if (fail && i === 1) return { ok: false, error: { message: '拒绝' } }
        if (switchSession) active = false
        return { ok: true, value: { file: refs[i], receiptId: 'receipt-' + i } }
      },
    },
    sessions: {
      list: {
        getSnapshot: () => ({
          byId: { s: { id: 's', retainedBy: { mainView: active ? 1 : 0 } } },
        }),
      },
      binding: () => binding,
    },
    remote: {},
  } as unknown as ClientContext).check('s')!
  const message = { text: '草稿', files }
  assert.equal(await session.send(message), 'rpc')
  uploads = 0
  fail = true
  await assert.rejects(session.send(message), /tests\.txt.*上传失败/)
  assert.equal(uploads, 2)
  uploads = 0
  fail = false
  switchSession = true
  await assert.rejects(session.send(message), /会话已切换/)
  assert.equal(uploads, 1)
  assert.equal(sent, 1)
})

test('look up only the current turn, even after many tool calls', async () => {
  const history = Array.from({ length: 300 }, () => chunk.event)
  history[210] = user('rpc').event
  const pages: number[][] = []
  const session = {
    seq: history.length as SessionLogOffset,
    async readEvents(from = 0, to = history.length) {
      pages.push([from, to])
      return history.slice(from, to)
    },
  }
  assert.equal((await currentTask({ agent: { session } })).id, id)
  assert.deepEqual(pages, [
    [236, 300],
    [172, 236],
  ])
  history[235] = event('turn/start').event
  await assert.rejects(currentTask({ agent: { session } }), /当前 CaseRelay/)
})

test('watch only an existing directory, reconcile ready, merge bursts and cancel pending reads', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reads = 0
  let signal: AbortSignal | undefined
  let notify: (() => void) | undefined
  const progress: number[][] = []
  const stop = observeSteps(
    {
      async steps() {
        reads++
        return reads === 1 ? undefined : [reads]
      },
      async watchSteps(_, change, cancel) {
        signal = cancel
        notify = change
        change()
        await new Promise<void>((resolve) =>
          cancel.addEventListener('abort', () => resolve()),
        )
      },
    },
    id,
    9,
    (steps) => progress.push(steps),
    () => assert.fail(),
  )
  await flush()
  assert.equal(notify, undefined)
  t.mock.timers.tick(2000)
  await flush()
  assert.deepEqual(progress, [[], [2], [3]])
  t.mock.timers.tick(10000)
  await flush()
  assert.equal(reads, 3)
  notify!()
  notify!()
  notify!()
  await flush()
  assert.equal(reads, 5)
  notify!()
  stop()
  await flush()
  assert.equal(signal?.aborted, true)
  assert.deepEqual(progress.at(-1), [5])
  t.mock.timers.tick(4000)
  assert.equal(reads, 6)
})

test('retry interrupted screenshot streams, recover from read errors and stop cleanly', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let watches = 0
  let reads = 0
  let errors = 0
  const stop = observeSteps(
    {
      async steps() {
        if (++reads === 2) throw new Error()
        return []
      },
      async watchSteps() {
        if (++watches === 1) throw new Error()
      },
    },
    id,
    3,
    () => {},
    () => errors++,
  )
  await flush()
  for (let i = 0; i < 2; i++) {
    t.mock.timers.tick(2000)
    await flush()
  }
  assert.equal(errors, 1)
  assert.equal(watches, 2)
  stop()
  t.mock.timers.tick(4000)
  assert.equal(reads, 3)
})
