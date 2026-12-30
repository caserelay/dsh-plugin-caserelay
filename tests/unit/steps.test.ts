import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSteps, formatSteps, blankBody, complete } from '@/shared/steps'
import { readCase } from '@/shared/cases'
import { acceptancePrompt, targets } from '@/client/dsh/acceptance'

test('move actions with their expectations and retain other sections', () => {
  const outline = parseSteps(blankBody + '\n## 备注\n\n| A | B |\n')
  assert.ok(outline)
  assert.ok(!complete(outline.steps))
  outline.steps = [
    { action: '编辑', expected: '新标题' },
    { action: '新增', expected: '可见' },
  ].reverse()
  const next = parseSteps(formatSteps(outline))
  assert.deepEqual(next?.steps, outline.steps)
  assert.ok(complete(outline.steps))
  assert.equal(next?.sections.at(-1)?.content, '\n| A | B |\n')
})
test('unsafe or mismatched lists remain in source mode', () => {
  for (const text of [
    blankBody.replace('1. ', '1. 内容\n2. 更多'),
    blankBody + '\n## 操作步骤\n',
    blankBody.replace('1. ', '1. 操作\n   - 说明'),
    'plain',
  ])
    assert.equal(parseSteps(text), undefined)
})
test('scope execution to the ticket and allowed environment without exposing URL secrets', () => {
  const item = readCase(
    'jira/QA-2/CASE-0001.md',
    '---\ntitle: Demo\nenvironments: [ft]\nplatforms: [mb]\n---\n',
  )
  const environments = ['ft', 'pre'].map((name) => ({
    name,
    origin: 'https://test.example',
    baseURL: 'https://test.example/?secret=value',
  }))
  assert.deepEqual(targets(item, { root: '/', environments }), [
    environments[0],
  ])
  const prompt = acceptancePrompt('demo', {
    path: item.path,
    environment: environments[0],
    platform: item.platforms[0],
    count: 2,
  })
  assert.ok(
    prompt.includes(item.path) &&
      prompt.includes('ft.json') &&
      prompt.includes('mb'),
  )
  assert.ok(!prompt.includes('secret'))
  assert.match(prompt, /原始 PNG 截图/)
  assert.match(prompt, /省略截图保存说明、文件名、路径和大小/)
  assert.doesNotMatch(prompt, /脱敏|打码/)
})

test('单条和批量验收仅按需附加业务规则与本次要求', () => {
  const task = {
    path: 'jira/QA-2/CASE-0001.md',
    environment: {
      name: 'ft',
      origin: 'https://test.example',
      baseURL: 'https://test.example',
    },
    platform: 'pc',
    count: 2,
  }
  for (const batch of [undefined, { id: 'batch', total: 2 }]) {
    const prompt = acceptancePrompt('demo', { ...task, batch })
    assert.doesNotMatch(
      prompt,
      /订单|下单|支付|付款|扣款|退款|撤单|空列表|【业务规则】|本次补充要求/,
    )
    const rule = { title: '显示精度', body: '结果保留两位小数。' }
    const extraPrompt = '核对页面刷新后的数值。'
    const custom = acceptancePrompt('demo', {
      ...task,
      batch,
      rules: { 'demo/RULE-0001': rule },
      extraPrompt,
    })
    assert.ok(custom.startsWith(prompt))
    assert.ok(custom.includes(rule.body))
    assert.ok(custom.endsWith(extraPrompt))
  }
})
