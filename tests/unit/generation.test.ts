import { renderNotice } from '@/shared/messages'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  generationPrompt,
  parseProposal,
  ticket,
} from '@/client/dsh/generation'
import {
  materialJira,
  prepareFile,
  readMaterial,
} from '@/client/pages/GeneratePage/material'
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
    'https:/jira.example.org/browse/DEMO-123',
    'https:jira.example.org/browse/DEMO-123',
    'https://jira.example.org/browse/',
    'https://jira.example.org/browse/DEMO-',
    'https://host/browse/DEMO-123/test',
  ])
    assert.equal(ticket(bad), undefined)
  const prompt = generationPrompt(id, issue, '需求正文', [original])
  assert.ok(prompt.includes(draftTool.name))
  assert.doesNotMatch(prompt, /不调用任何工具|最终回复首行|DRAFT/)
  assert.match(prompt, /不查询外部来源/)
  assert.match(prompt, /CASE-0001.md/)
  assert.doesNotMatch(prompt, /custom: keep|secret=/)
  assert.doesNotMatch(prompt, /ego-browser|jira\.example\.org/)
  for (const [body, checked] of [
    ['需求正文', true],
    ['', false],
  ] as const) {
    const linked = generationPrompt(id, issue, body, [], checked)
    assert.match(linked, /ego-browser/)
    assert.ok(linked.includes(issue.url))
    assert.doesNotMatch(linked, /secret=|#comment/)
  }
})

test('Jira 编号仅用于归档，只有编号时阻止生成，残留的勾选状态不能触发查询', () => {
  const issue = ticket('DEMO-1234')!
  for (const folder of ['jira/DEMO-1234', 'regression/tasks/edit']) {
    for (const checked of [true, false]) {
      assert.throws(
        () => generationPrompt(id, issue, '  ', [], checked, folder),
        /补充正文/,
      )
      const local = generationPrompt(id, issue, '编辑待办', [], checked, folder)
      assert.match(local, /不查询外部来源/)
      assert.doesNotMatch(local, /ego-browser|Jira 集成|"url"|"jira":/)
      assert.ok(local.includes(folder))
    }
  }
})
test('开发提交的 Markdown 测试清单可直接作为验收和稳定回归的草稿输入', async () => {
  const text =
    '# 修改待办\nJira: DEMO-1234\n\n- [ ] 编辑后按 Escape，保留原标题。\n- [ ] 长度上限待确认。'
  const file = new File(['\uFEFF' + text], 'review.MD')
  const body = await readMaterial(file)
  assert.equal(body, text)
  const key = materialJira([await prepareFile(file)])!
  assert.equal(key, 'DEMO-1234')
  const prompt = generationPrompt(id, ticket(key)!, body, [original])
  assert.match(prompt, /Markdown 测试清单/)
  assert.match(prompt, /不查询外部来源/)
  assert.match(prompt, /不读取源码/)
  assert.match(prompt, /缺少依据的预期列入 questions/)
  assert.doesNotMatch(prompt, /review\.MD|ego-browser/)
  const data = JSON.parse(prompt.split('\n需求数据\n')[1])
  assert.equal(data.requirement, text)
  assert.equal(data.folder, 'jira/DEMO-1234')
  assert.equal(data.existing[0].file, 'CASE-0001.md')
  const reg = generationPrompt(
    id,
    { key: '', url: '' },
    body,
    [],
    false,
    'regression/tasks/edit',
  )
  assert.match(reg, /稳定回归/)
  assert.match(reg, /不查询外部来源/)
  assert.equal(
    generationPrompt(id, ticket(key)!, body, [original], true),
    prompt,
  )
  assert.throws(
    () => generationPrompt(id, ticket(key)!, '测'.repeat(60000), []),
    /60,000/,
  )
})

test('多份附件只预填唯一的 Jira 编号，忽略清单中的普通链接', async () => {
  const prepare = (s: string) => prepareFile(new File([s], 'test.md'))
  const a = await prepare('Jira 编号：demo-1234\r\n关联 DEMO-1')
  const b = await prepare('---\njiraId: DEMO-1234\n---')
  const other = await prepare('Jira: DEMO-2')
  const none = await prepare('参考 DEMO-1 和 https://example.org/browse/DEMO-2')
  assert.equal(materialJira([a, b, none]), 'DEMO-1234')
  assert.equal(materialJira([none]), undefined)
  assert.equal(materialJira([a, other]), undefined)
  assert.equal(
    materialJira([await prepare('Jira: DEMO-1\nJira: DEMO-2')]),
    undefined,
  )
  assert.equal(materialJira([await prepare('Jira: ../DEMO-1')]), undefined)
})

test('附件可独立生成两种草稿，不拼接正文，读取 Jira 仍需明确授权', () => {
  const files = [
    new File(['x'.repeat(70000)], 'private.md'),
    new File(['私有清单'], 'notes.txt'),
  ]
  const issue = ticket('https://jira.example.org/browse/DEMO-1234')!
  for (const text of ['', '请覆盖取消编辑']) {
    const input = { text, files }
    const prompt = generationPrompt(id, issue, input, [original])
    assert.match(prompt, /2 个附件/)
    assert.match(prompt, /逐个完整读取/)
    assert.match(prompt, /附件缺失/)
    assert.doesNotMatch(
      prompt,
      /private\.md|私有清单|ego-browser|jira\.example\.org/,
    )
    const data = JSON.parse(prompt.split('\n需求数据\n')[1])
    assert.equal(data.requirement, text)
    assert.equal(data.existing.length, 1)
    assert.match(generationPrompt(id, issue, input, [], true), /ego-browser/)
    assert.doesNotMatch(
      generationPrompt(id, ticket(issue.key)!, input, [], true),
      /ego-browser/,
    )
    assert.match(
      generationPrompt(
        id,
        { key: '', url: '' },
        input,
        [],
        false,
        'regression/tasks/edit',
      ),
      /稳定回归/,
    )
  }
})

test('附件支持 Markdown 和 TXT，拒绝空文件、二进制、非 UTF-8 以及超过限制的文件', async () => {
  for (const ext of ['md', 'markdown', 'txt'])
    assert.equal(await readMaterial(new File(['中文'], 'test.' + ext)), '中文')
  await assert.rejects(
    readMaterial(new File(['内容'], 'test.md.exe')),
    /Markdown/,
  )
  await assert.rejects(readMaterial(new File(['\n '], 'test.md')), /为空/)
  await assert.rejects(readMaterial(new File(['a\0b'], 'test.md')), /无法读取/)
  await assert.rejects(
    readMaterial(new File([new Uint8Array([0xff])], 'test.md')),
    /UTF-8/,
  )
  await assert.rejects(
    readMaterial(new File(['x'.repeat(256 * 1024 + 1)], 'test.md')),
    /256 KiB/,
  )
})

test('验收和回归草稿继承选中的平台，保存后平台不变', () => {
  const issue = ticket('DEMO-123')!
  for (const folder of ['jira/DEMO-123', 'regression/tasks/edit']) {
    for (const platforms of [['pc'], ['mb'], ['pc', 'mb']]) {
      const prompt = generationPrompt(
        id,
        issue,
        '编辑待办',
        [],
        false,
        folder,
        platforms,
      )
      const data = JSON.parse(prompt.split('\n需求数据\n')[1])
      assert.deepEqual(data.platforms, platforms)
      const { drafts } = parseProposal(reply([row]), id, [], platforms)
      const path = folder + '/CASE-0002.md'
      const saved = serializeCase(path, null, drafts[0].fields)
      assert.deepEqual(readCase(path, saved).platforms, platforms)
    }
  }
  assert.throws(
    () =>
      generationPrompt(id, issue, '编辑待办', [], false, 'jira/DEMO-123', []),
    /至少选择一个适用平台/,
  )
})

test('双端可分开生成，越界或改写原用例平台的草稿列入待确认', () => {
  const desktop = { ...row, title: '电脑端取消编辑', platforms: ['pc'] }
  const mobile = { ...row, title: '移动端取消编辑', platforms: ['mb'] }
  const update = { ...desktop, file: 'CASE-0001.md', title: original.title }
  const both = parseProposal(
    reply([desktop, mobile, update]),
    id,
    [original],
    ['pc', 'mb'],
  )
  assert.deepEqual(
    both.drafts.map((d) => d.fields.platforms),
    [['pc'], ['mb']],
  )
  assert.match(renderNotice(both.questions.at(-1)!), /不能更改原用例/)
  const onlyMobile = parseProposal(reply([desktop, mobile]), id, [], ['mb'])
  assert.deepEqual(
    onlyMobile.drafts.map((d) => d.fields.title),
    [mobile.title],
  )
  assert.match(renderNotice(onlyMobile.questions.at(-1)!), /超出本次所选范围/)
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
test('草稿回传保留不同执行编号的同源变体和缺失原因相同的待确认事项', async () => {
  const variants = ['A-01/PC/默认', 'A-01/PC/折扣']
  const cases = variants.map((key) => ({
    title: '商品报价 ' + key,
    summary: key + ' 核对商品详情页的报价',
    preconditions: '确认开测窗口并复核版本',
    steps: [{ action: '打开商品详情页', expected: '页面报价与对应样本一致' }],
  }))
  const questions = ['A-01/PC/赠品', 'A-01/PC/套装'].map(
    (key, i) =>
      '待补齐第 ' + (i + 2) + ' 行 ' + key + ' 缺少样本，请提供商品编号',
  )
  const payload = { runId: id, cases, questions }
  assert.equal(await draftTool.execute(payload, context(request)), true)
  const proposal = parseProposal(payload, id, [])
  assert.deepEqual(
    proposal.drafts.map(({ fields }) => fields.summary),
    cases.map((item) => item.summary),
  )
  assert.deepEqual(proposal.questions, questions)
  assert.deepEqual(parseProposal({ ...payload, cases: [] }, id, []), {
    drafts: [],
    questions,
  })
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
