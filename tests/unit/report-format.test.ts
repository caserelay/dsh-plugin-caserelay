import { MessageError, renderNotice, dictionaryText } from '@/shared/messages'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markdown, readMarkdownReport } from '@/shared/markdown-report'
import { canRetest } from '@/shared/retests'

const fields = {
  source: 'script',
  tool: 'Playwright',
  site: 'todomvc',
  environment: 'development',
  title: '清除待办',
  caseKey: 'regression/tasks/remove/CASE-0031',
  platform: 'pc',
  executedAt: '2026-12-30T06:42:20.123Z',
  status: 'FLAKY',
  testLocation: 'tasks.spec.ts:10',
  attempts: 2,
  duration: 300,
  reportUrl: 'https://example.com/qa/index.html#?testId=case%2F31',
}
const path = 'development/' + fields.caseKey + '_2026-12-30_064220_123.md'
test('脚本报告保留重试次数、耗时和原始链接，独立于插件复测', () => {
  for (const source of ['script', undefined]) {
    const report = readMarkdownReport(path, markdown({ ...fields, source }))
    assert.ok('id' in report)
    assert.equal(report.source, 'script')
    assert.equal(report.status, 'flaky')
    assert.equal(report.testLocation, fields.testLocation)
    assert.equal(report.duration, 300)
    assert.equal(report.attempts, 2)
    assert.equal(report.reportUrl, fields.reportUrl)
    assert.equal(report.batchId, undefined)
    assert.equal(report.retest, undefined)
    assert.equal(canRetest(report), false)
  }
})

test('插件和脚本共享结果、取证和站内链接，字段和路径均须合法', () => {
  const detail = {
    ...fields,
    reportUrl: '/qa/run.html',
    status: 'FAIL',
    actualResult: '标题未更新',
    failureReason: '内容不符',
    evidence: '详见日志',
  }
  const result = readMarkdownReport(path, markdown(detail))
  assert.ok('id' in result)
  assert.equal(result.text, detail.failureReason)
  assert.equal(result.actualResult, detail.actualResult)
  assert.equal(result.evidence, detail.evidence)
  assert.equal(result.reportUrl, detail.reportUrl)
  for (const extra of [
    { reportUrl: 'javascript:alert(1)' },
    { reportUrl: '//example.com/' },
    { reportUrl: 'https://user:pass@example.com/' },
    { source: 'plugin' },
    { source: 'unknown' },
    { originalBatchId: 'x' },
    { caseRevision: 'x' },
    { attempts: 0 },
    { duration: -1 },
    { environment: 'ft' },
  ])
    assert.throws(() =>
      readMarkdownReport(path, markdown({ ...detail, ...extra })),
    )
})

test('invalid report fields retain the path and a translatable reason', () => {
  const step = { action: 'A', expected: 'E', actual: 'A', status: 'PASS' }
  for (const [key, invalid] of [
    ['error.reportUrl', { reportUrl: 'javascript:alert(1)' }],
    ['error.reportField', { duration: -1 }],
    ['error.reportSteps', { steps: [] }],
    ['error.reportStepFields', { steps: [{}] }],
    [
      'error.reportScreenshot',
      { steps: [{ ...step, screenshot: '../bad.gif' }] },
    ],
    ['error.reportOutcome', { steps: [{ ...step, status: 'FAIL' }] }],
  ] as const)
    assert.throws(
      () => readMarkdownReport(path, markdown({ ...fields, ...invalid })),
      (error) => {
        assert.ok(error instanceof MessageError)
        assert.equal(error.notice.key, key)
        const text = renderNotice(error.notice, dictionaryText('en'))
        assert.ok(text.includes(path.slice(fields.environment.length + 1)))
        assert.doesNotMatch(text, /\p{Script=Han}|\{\w+\}/u)
        assert.match(error.message, /\p{Script=Han}/u)
        return true
      },
    )
})
