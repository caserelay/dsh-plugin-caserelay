import { renderNotice } from '@/shared/messages'
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { generationPrompt, lastGeneration } from '@/client/dsh/generation'
import {
  generationSession,
  loadSavedCases,
} from '@/client/dsh/generationSession'
import { readCase } from '@/shared/cases'
import { draftToolName } from '@/shared/drafts'
import type { EventEntry } from '@/types/dsh/events'
import type { CaseItem } from '@/types/cases'

const id = '27c69f01-5337-4996-a28a-6dd2d14a4943'
const requestId = 'rpc-1'
const key = 'DEMO-1234'
const folder = 'jira/' + key
const platforms = ['pc', 'mb']
const issue = { key, url: '' }
const prompt = generationPrompt(
  id,
  issue,
  '测试清单',
  [],
  false,
  folder,
  platforms,
)
const row = {
  title: '修改标题',
  steps: [{ action: '保存', expected: '标题已更新' }],
}
function message(text = prompt): EventEntry {
  return {
    event: {
      type: 'user/message',
      data: {
        source: { kind: 'user', rpcId: requestId },
        content: [{ type: 'text', text }, { type: 'file' }],
      },
    },
  }
}
function receipt(cases: object[] = [row], runId = id): EventEntry {
  return {
    event: {
      type: 'tool/ptc-dispatch',
      data: {
        name: draftToolName,
        meta: {
          caserelayDrafts: { runId, cases, questions: ['请确认测试数据'] },
        },
      },
    },
  }
}
const end: EventEntry = {
  event: { type: 'turn/end', data: { reason: { kind: 'completed' } } },
}
function binding(sessionId: string, entries: EventEntry[] = []) {
  const listeners = new Set<() => void>()
  return {
    sessionId,
    events: {
      getSnapshot: () => ({ entries }),
      subscribe(fn: () => void) {
        listeners.add(fn)
        return () => listeners.delete(fn)
      },
    },
    replace(next: EventEntry[]) {
      entries = next
      listeners.forEach((fn) => fn())
    },
    listeners,
  }
}
function catalog(items: CaseItem[] = [], errors: string[] = []) {
  const reads: string[] = []
  return {
    reads,
    async load(target?: string) {
      reads.push(target!)
      return { library: [], ruleErrors: [], folders: [], items, errors }
    },
  }
}

test('制定执行计划按保存回执顺序读取最新用例，忽略同目录其他文件', async () => {
  const first = readCase(
    folder + '/CASE-0001.md',
    '---\ntitle: 原标题\n---\n原步骤\n',
  )
  const second = readCase(folder + '/CASE-0002.md', '---\ntitle: 第二条\n---\n')
  const items = [first, second, { ...first, path: folder + '/CASE-0003.md' }]
  const store = catalog(items, [folder + '/CASE-0004.md 格式错误'])
  const files = ['CASE-0002.md', 'CASE-0001.md']
  assert.deepEqual(await loadSavedCases(store, folder, files), [second, first])
  const latest = readCase(first.path, '---\ntitle: 新标题\n---\n新步骤\n')
  items[0] = latest
  assert.deepEqual(await loadSavedCases(store, folder, files), [second, latest])
  assert.deepEqual(store.reads, [folder, folder])
})

test('保存的用例缺失或读取失败时指出文件，避免漏项', async () => {
  const path = folder + '/CASE-0001.md'
  const files = ['CASE-0001.md']
  await assert.rejects(
    loadSavedCases(catalog(), folder, files),
    /找不到.*CASE-0001\.md/,
  )
  await assert.rejects(
    loadSavedCases(catalog([], [path + ' 格式错误']), folder, files),
    /CASE-0001\.md 格式错误/,
  )
})

test('切到聊天后收到回执，返回面板恢复审核，保留编辑、勾选和部分保存进度', () => {
  const bindingA = binding('draft-live', [message()])
  const store = catalog()
  const first = generationSession(bindingA)
  first.advance('prepare', '准备材料')
  const startedAt = first.snapshot().progress!.startedAt
  assert.ok(startedAt)
  first.advance('submit', '等待接收', {
    id,
    requestId,
    folder,
    platforms,
    key,
    existing: [],
  })
  const leave = first.watch(store)
  assert.equal(first.snapshot().progress?.phase, 'generate')
  assert.equal(first.snapshot().progress?.startedAt, startedAt)
  leave()
  assert.equal(bindingA.listeners.size, 0)
  bindingA.replace([
    message(),
    receipt([row, { ...row, title: '取消保存' }]),
    end,
  ])
  const returned = generationSession(bindingA)
  returned.watch(store)()
  assert.equal(returned.snapshot().progress, undefined)
  const proposal = returned.snapshot().proposal!
  assert.equal(proposal.drafts.length, 2)
  assert.deepEqual(proposal.questions, ['请确认测试数据'])
  assert.deepEqual(proposal.drafts[0].fields.platforms, platforms)
  returned.patch(0, { receipt: 'CASE-0001.md', selected: false })
  returned.patch(1, {
    fields: { ...proposal.drafts[1].fields, title: '编辑后' },
    selected: false,
  })
  const review = generationSession(bindingA)
  review.watch(store)()
  const rows = review.snapshot().proposal!.drafts
  assert.equal(rows[0].receipt, 'CASE-0001.md')
  assert.equal(rows[1].fields.title, '编辑后')
  assert.equal(rows[1].selected, false)
  assert.equal(
    generationSession(binding('draft-other')).snapshot().proposal,
    undefined,
  )
  assert.deepEqual(store.reads, [])
})

test('重建面板时会话历史延迟到达，仅从匹配的工具回执恢复，放弃后不再恢复', async () => {
  const current = binding('draft-history')
  const drafts = generationSession(current)
  const store = catalog()
  drafts.watch(store)
  current.replace([message(), receipt([row], 'other')])
  assert.equal(drafts.snapshot().proposal, undefined)
  assert.deepEqual(store.reads, [])
  current.replace([message(), receipt(), end])
  await setImmediate()
  assert.equal(drafts.snapshot().proposal?.folder, folder)
  assert.equal(drafts.snapshot().proposal?.key, key)
  assert.deepEqual(store.reads, [folder])
  assert.equal(current.listeners.size, 0)
  drafts.close()
  drafts.watch(store)()
  assert.deepEqual(store.reads, [folder])
  assert.equal(drafts.snapshot().proposal, undefined)
})

test('恢复进行中的生成请求使用会话时间，收到回执后结束计时', async () => {
  const request = message()
  request.event.time = Date.now() - 90000
  const current = binding('draft-progress', [request])
  const drafts = generationSession(current)
  const leave = drafts.watch(catalog())
  assert.equal(drafts.snapshot().progress?.startedAt, request.event.time)
  assert.equal(drafts.snapshot().progress?.phase, 'generate')
  current.replace([request, receipt(), end])
  assert.equal(drafts.snapshot().progress?.phase, 'review')
  assert.equal(drafts.snapshot().progress?.startedAt, request.event.time)
  await setImmediate()
  assert.equal(drafts.snapshot().progress, undefined)
  assert.equal(drafts.snapshot().proposal?.drafts.length, 1)
  leave()
})

test('停止等待后忽略迟到的回执，无法从聊天文字、错误目录或后续回合恢复', () => {
  const current = binding('draft-stop', [message()])
  const drafts = generationSession(current)
  const store = catalog()
  drafts.watch(store)
  drafts.close()
  current.replace([message(), receipt(), end])
  assert.equal(drafts.snapshot().proposal, undefined)
  assert.match(renderNotice(drafts.snapshot().error!), /停止/)
  assert.equal(drafts.snapshot().progress, undefined)
  assert.equal(
    lastGeneration([message(prompt.replace(folder, '../cases'))]),
    undefined,
  )
  assert.equal(
    lastGeneration([message(prompt.replace('["pc","mb"]', '["ios"]'))]),
    undefined,
  )
  assert.equal(
    lastGeneration(
      [
        message(prompt),
        message(prompt.replace(id, '11111111-1111-1111-1111-111111111111')),
      ],
      '11111111-1111-1111-1111-111111111111',
    ),
    undefined,
  )
  const chat: EventEntry = {
    event: {
      type: 'assistant/message',
      data: { content: [{ type: 'text', text: '已提交草稿' }] },
    },
  }
  generationSession(
    binding('draft-no-tool', [message(), chat, end, receipt()]),
  ).watch(store)()
  assert.deepEqual(store.reads, [])
})

test('恢复稳定回归时保留工单关联，原用例已变更时转入待确认', async () => {
  const path = 'regression/tasks/edit'
  const original = readCase(
    path + '/CASE-0001.md',
    '---\ntitle: 原标题\nplatforms: [pc]\n---\n## 操作步骤\n\n1. 保存\n\n## 预期结果\n\n1. 成功\n',
  )
  const text = generationPrompt(
    id,
    issue,
    '修改标题',
    [original],
    false,
    path,
    ['pc'],
  )
  for (const changed of [false, true]) {
    const store = catalog([
      changed ? { ...original, title: '已被其他人修改' } : original,
    ])
    const drafts = generationSession(
      binding('draft-edit-' + changed, [
        message(text),
        receipt([{ ...row, file: 'CASE-0001.md' }]),
        end,
      ]),
    )
    drafts.watch(store)
    await setImmediate()
    const result = drafts.snapshot().proposal!
    assert.equal(result.key, key)
    assert.equal(result.folder, path)
    assert.equal(result.drafts.length, changed ? 0 : 1)
    if (changed)
      assert.match(
        result.questions.map((q) => renderNotice(q)).join(' '),
        /已变更/,
      )
    else assert.equal(result.drafts[0].selected, false)
  }
})

test('全部保存后只记已处理编号，面板或会话绑定重建均不重复导入', async (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const closed = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (name: string) => closed.get(name) ?? null,
      setItem: (name: string, value: string) => closed.set(name, value),
    },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const native = receipt()
  native.event.type = 'tool/result'
  const entries = [message(), native, end]
  const store = catalog()
  const drafts = generationSession(binding('draft-saved', entries))
  drafts.watch(store)()
  await setImmediate()
  assert.equal(drafts.snapshot().proposal?.drafts.length, 1)
  drafts.patch(0, { receipt: 'CASE-0001.md', selected: false })
  assert.deepEqual([...closed.values()], [id])
  assert.equal(drafts.snapshot().proposal?.drafts[0].receipt, 'CASE-0001.md')
  drafts.watch(store)()
  assert.equal(drafts.snapshot().proposal, undefined)
  const restored = generationSession(binding('draft-saved', entries))
  restored.watch(store)()
  await setImmediate()
  assert.equal(restored.snapshot().proposal, undefined)
  assert.deepEqual(store.reads, [folder])
})
