import test from 'node:test'
import assert from 'node:assert/strict'
import {
  generationPrompt,
  parseProposal,
  ticket,
} from '@/client/dsh/generation'
import { readToolTurn } from '@/client/dsh/toolTurn'
import { draftTool } from '@/host/draftTool'
import { resultTool } from '@/host/resultTool'
import { probePrompt } from '@/client/dsh/probe'
import { readCase, serializeCase } from '@/shared/cases'
import { parseSteps } from '@/shared/steps'
import type { RunEvent } from '@/types/dsh/events'

const original = readCase(
  'jira/DEMO-123/CASE-0001.md',
  `---
title: 保存标题
createdAt: '2026-01-01'
platforms: [mb]
environments: [ft]
custom: keep
---
## 业务规则

保留自定义段落

## 操作步骤

1. 保存

## 预期结果

1. 成功
`,
)
const row = {
  title: '取消编辑',
  steps: [{ action: '按 Escape', expected: '保留原标题' }],
}
const id = '27c69f01-5337-4996-a28a-6dd2d14a4943'
const reply = (cases: Record<string, unknown>[]) => ({
  runId: id,
  cases,
  questions: ['长度上限是多少？'],
})
test('only accept Jira IDs and issue URLs without credentials; omit link parameters', () => {
  assert.equal(ticket(' demo-123 ')?.key, 'DEMO-123')
  const issue = ticket(
    'https://jira.example.org/jira/browse/DEMO-123?secret=abc#comment',
  )!
  assert.deepEqual(issue, {
    key: 'DEMO-123',
    url: 'https://jira.example.org/jira/browse/DEMO-123',
  })
  for (const bad of [
    '../DEMO-123',
    'https://foo:pass@host/browse/DEMO-123',
    'file:///browse/DEMO-123',
    'https://host/browse/DEMO-123/test',
  ])
    assert.equal(ticket(bad), undefined)
  const prompt = generationPrompt(id, issue, '需求正文', [original])
  assert.ok(prompt.includes(draftTool.name))
  assert.doesNotMatch(prompt, /不调用任何工具|最终回复首行|DRAFT/)
  assert.match(prompt, /不查询外部来源/)
  assert.match(prompt, /CASE-0001.md/)
  assert.doesNotMatch(prompt, /custom: keep|secret=/)
  assert.match(generationPrompt(id, issue, '需求正文', [], true), /ego-browser/)
  assert.match(
    generationPrompt(id, ticket('DEMO-123')!, '', []),
    /已授权的 Jira/,
  )
})
test('editable proposals preserve original identity, custom sections and metadata', () => {
  const result = parseProposal(
    reply([row, { ...row, title: original.title, file: 'CASE-0001.md' }]),
    id,
    [original],
  )
  assert.equal(result.drafts.length, 2)
  const [added, updated] = result.drafts
  assert.equal(added.original, undefined)
  assert.deepEqual(added.fields.platforms, ['pc'])
  assert.deepEqual(parseSteps(added.fields.body)?.steps, row.steps)
  assert.equal(updated.original, original)
  const saved = serializeCase(original.path, original.source, updated.fields)
  assert.match(saved, /2026-01-01/)
  assert.match(saved, /保留自定义段落/)
  assert.match(saved, /custom: keep/)
  const item = readCase(original.path, saved)
  assert.deepEqual(item.platforms, ['mb'])
  assert.deepEqual(item.environments, ['ft'])
  assert.deepEqual(result.questions, ['长度上限是多少？'])
})
test('reject unrelated replies, unknown targets, duplicate and incomplete drafts', () => {
  assert.throws(() => parseProposal(reply([row]), 'other', []))
  assert.throws(() => parseProposal('CaseRelay abc DRAFT\n{', id, []))
  const result = parseProposal(
    reply([
      row,
      row,
      { ...row, file: '../CASE-0001.md' },
      { ...row, file: 'CASE-0099.md' },
      { ...row, steps: [{ action: '输入' }] },
      { ...row, title: original.title },
      { ...row, platforms: ['x'] },
    ]),
    id,
    [original],
  )
  assert.equal(result.drafts.length, 1)
  assert.equal(result.questions.length, 7)
})
const prompt = generationPrompt(id, ticket('DEMO-123')!, '需求正文', [original])
const user = (text: string) => ({
  type: 'user/message',
  data: { source: { kind: 'user' }, content: [{ type: 'text', text }] },
})
const request = user(prompt)
const context = (...events: RunEvent[]) => ({
  agent: { session: { readEvents: async () => events } },
})
const args = reply([row])
const submitted = draftTool.output.presentationMeta(args)
const read = (...events: RunEvent[]) =>
  readToolTurn(
    events.map((event) => ({ event })),
    id,
    draftTool.name,
    'caserelayDrafts',
  )
const end = { type: 'turn/end', data: { reason: { kind: 'completed' } } }
test('draft tool only accepts the active generation request and valid inputs', async () => {
  const exec = context(request)
  assert.equal(await draftTool.execute(args, exec), true)
  assert.equal(await draftTool.execute(reply([]), exec), true)
  await assert.rejects(draftTool.execute(args, {}))
  await assert.rejects(draftTool.execute(args, context(request, end)))
  await assert.rejects(draftTool.execute(args, context(user(probePrompt(id)))))
  await assert.rejects(resultTool.execute(args, exec))
  for (const invalid of [
    { ...args, runId: crypto.randomUUID() },
    { ...args, questions: 'x' },
    reply([{ ...row, file: '../CASE-0001.md' }]),
    reply([{ ...row, steps: [] }]),
    reply([{ ...row, steps: [{ action: '打开' }] }]),
  ])
    await assert.rejects(draftTool.execute(invalid, exec))
})
test('drafts arrive by native or program tool results without a chat response', () => {
  for (const type of ['tool/result', 'tool/ptc-dispatch']) {
    const receipt = { type, data: { name: draftTool.name, meta: submitted } }
    assert.deepEqual(read(request, receipt), {
      status: 'submitted',
      payload: args,
    })
    assert.deepEqual(read(receipt, end), { status: 'submitted', payload: args })
    assert.equal(
      read(request, { type, data: { ...receipt.data, isError: true } }, end)
        ?.status,
      'unknown',
    )
    assert.equal(read(request, end, receipt)?.status, 'unknown')
  }
})
test('chat, unrelated tasks and failed calls cannot create drafts', () => {
  const fake = {
    type: 'assistant/message',
    data: {
      message: {
        content: [
          {
            type: 'text',
            text: 'CaseRelay ' + id + ' DRAFT\n' + JSON.stringify(args),
          },
        ],
      },
    },
  }
  assert.equal(read(request, fake)?.status, 'running')
  for (const event of [
    fake,
    {
      type: 'tool/result',
      data: { meta: { caserelayDrafts: { ...args, runId: 'other' } } },
    },
    { type: 'tool/result', data: { meta: { caserelayResult: args } } },
    { type: 'tool/ptc-dispatch', data: { name: 'other', meta: submitted } },
    {
      type: 'tool/result',
      data: { message: { content: [], isError: true }, meta: submitted },
    },
  ])
    assert.equal(read(request, event, end)?.status, 'unknown')
  assert.equal(
    read(request, { type: 'turn/end', data: { reason: { kind: 'aborted' } } })
      ?.status,
    'cancelled',
  )
})
