import { parseReceipt } from '@/shared/result'
import { projectCommand } from '@/host/project'
import { runProjectCommand } from '@/client/dsh/project'
import { dependencyStore } from '@/client/dsh/dependencies'
import { type CheckSession } from '@/types/execution'
import { recordResult } from '@/client/dsh/record'
import { readToolTurn } from '@/client/dsh/toolTurn'
import {
  evidenceSummary,
  describeExecutionError,
} from '@/client/utils/evidence'
import { summarizeOutcomes } from '@/shared/reports'
import {
  msg,
  errorNotice,
  MessageError,
  renderNotice,
  isNotice,
} from '@/shared/messages'
import { paginateReports } from '@/client/utils/reportPagination'
import type { Report } from '@/types/reports'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTranslator, dictionaries } from '@/client/i18n'
import enLocale from '../../locale/en.json' with { type: 'json' }
import zhLocale from '../../locale/zh.json' with { type: 'json' }
import { parseSteps } from '@/shared/steps'
import type { ClientContext, LocaleService } from '@/types/dsh/client'

function translator(active: string) {
  const service: LocaleService = {
    getSnapshot: () => ({ active }),
    subscribe: () => () => {},
    register: () => () => {},
    bind(namespace) {
      assert.equal(namespace, 'caserelay')
      const dict: Record<string, string> =
        active === 'zh' ? dictionaries.zh : dictionaries.en
      return (key, params) =>
        dict[key].replace(/\{(\w+)\}/g, (_, name) => String(params?.[name]))
    },
  }
  return createTranslator(service)
}

function checkTranslations(
  zh: Record<string, string>,
  en: Record<string, string>,
) {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  const placeholders = (value: string) => (value.match(/\{\w+\}/g) ?? []).sort()
  for (const key of Object.keys(zh)) {
    assert.ok(zh[key].trim() && en[key].trim(), key)
    assert.doesNotMatch(en[key], /\p{Script=Han}/u, key)
    assert.deepEqual(placeholders(zh[key]), placeholders(en[key]), key)
  }
}

test('both locale files provide the plugin title and description for DSH', () => {
  assert.ok(zhLocale.meta.title && zhLocale.meta.description)
  checkTranslations(zhLocale.meta, enLocale.meta)
})

test('Chinese and English share all UI keys and interpolation parameters', () => {
  checkTranslations(zhLocale.ui, enLocale.ui)
})

test('localized UI keeps IDs, case text and external diagnostics intact', () => {
  const t = translator('en')
  assert.equal(
    t.outcome({ status: 'blocked', preconditionBlocked: '业务原文' }),
    'Blocked by preconditions',
  )
  assert.equal(t.outcome({ status: 'cancelled' }), 'Interrupted')
  const text = '测试标题 {count}'
  assert.equal(
    t('delete.confirmCase', { title: text }),
    'Delete the case “' + text + '”?',
  )
  assert.equal(t.batch('执行整组 tasks/edit'), 'Run group tasks/edit')
  assert.equal(
    t.message(
      msg('notice.attachment', { name: '需求.xlsx', detail: 'Network error' }),
    ),
    'Failed to upload “需求.xlsx”. Network error',
  )
  assert.equal(
    t.message(
      msg('notice.path', {
        path: 'jira/ABC-1/CASE-0001.md',
        reason: msg('error.titleRequired'),
      }),
    ),
    'jira/ABC-1/CASE-0001.md Missing case title.',
  )
  assert.equal(
    t.message('第三方服务返回的原始信息'),
    '第三方服务返回的原始信息',
  )
  assert.equal(
    t.message(
      msg('error.importDraft', { index: 2, reason: msg('error.stepsMissing') }),
    ),
    'Draft 2 was not imported. No steps provided.',
  )
  assert.equal(
    summarizeOutcomes(
      [
        { status: 'passed' },
        { status: 'error' },
        { status: 'error' },
        {},
        {},
        {},
      ],
      true,
      t,
    ).summary,
    'Passed 1 · Execution error 2 · Not run 3',
  )
  assert.equal(
    evidenceSummary(
      {
        actions: ['1', '2', '3', '4'],
        text: '3. FAIL 观察',
        available: [1, 2],
      } as Report,
      t,
    ).summary,
    'Step screenshots: 2 / 3 · Steps not run: 1',
  )
  assert.equal(
    summarizeOutcomes(
      [{ status: 'passed' }, { status: 'error' }, { status: 'error' }],
      false,
      translator('zh'),
    ).summary,
    '通过 1 · 执行异常 2',
  )
  assert.equal(translator('fr').locale, 'en-US')
})

test('localized headings do not change the Markdown contract', () => {
  const body = '## 操作步骤\n\n1. 输入测试\n\n## 预期结果\n\n1. 成功\n'
  const outline = parseSteps(body)
  assert.ok(outline)
  assert.equal(translator('en').section('任务'), '任务')
  const headings = outline.sections.map((s) => s.heading)
  const enUI = translator('en')
  assert.deepEqual(
    headings.map((h) => enUI.section(h)),
    ['Steps', 'Expected result'],
  )
  assert.deepEqual(outline, parseSteps(body))
  assert.deepEqual(headings, ['操作步骤', '预期结果'])
})

test('reports match English and original status names without changing the stored result', () => {
  const t = translator('en')
  const report: Report = {
    id: 'r1',
    batch: 'b1',
    total: 1,
    started: 1,
    path: 'jira/TEST-1/CASE-0001.md',
    title: '原始标题',
    environment: 'test',
    platform: 'pc',
    status: 'error',
    text: '原始记录',
    actions: [],
    expected: [],
    available: [],
  }
  const input = Object.freeze([Object.freeze(report)])
  for (const query of ['execution error', '执行异常', '原始标题']) {
    const result = paginateReports(
      input,
      { query, exceptions: true, requested: 1, size: 10 },
      undefined,
      t.outcome,
    )
    assert.equal(result.total, 1)
    assert.equal(result.rows[0].visible[0], report)
  }
})

test('multiple failures stay separate across a language change', () => {
  const notices = [
    msg('error.taskRead', { value: '11111111' }),
    msg('error.taskRead', { value: '22222222' }),
    msg('error.pathRead', { value: 'docs/reports/env/abc.md' }),
  ]
  assert.equal(
    translator('en').message(notices),
    'Cannot read task 11111111\nCannot read task 22222222\nCannot read docs/reports/env/abc.md',
  )
  assert.equal(
    translator('zh').message(notices),
    '无法读取任务 11111111\n无法读取任务 22222222\n无法读取 docs/reports/env/abc.md',
  )
  assert.equal(translator('en').message('项目操作失败。'), '项目操作失败。')
  assert.equal(
    translator('en').message(
      msg('notice.attachment', {
        name: '备注、测试.md',
        detail: '原始服务错误 {name}',
      }),
    ),
    'Failed to upload “备注、测试.md”. 原始服务错误 {name}',
  )
})

test('model diagnostics use the same keys for drafts, browser checks and archived runs', () => {
  const en = translator('en')
  for (const [code, label] of [
    ['TRANSPORT', 'Model connection failed'],
    ['TIMEOUT', 'Model request timed out'],
    ['OTHER', 'DSH turn incomplete'],
  ]) {
    const turn = readToolTurn(
      [
        {
          event: {
            type: 'user/message',
            data: {
              source: { kind: 'user' },
              content: [{ type: 'text', text: '[CaseRelay test]' }],
            },
          },
        },
        {
          event: {
            type: 'turn/end',
            data: {
              reason: {
                kind: 'failed',
                error: { code, message: '原始错误 {reason}' },
              },
            },
          },
        },
      ],
      'test',
      'tool',
      'caserelayDrafts',
    )
    assert.ok(turn?.status === 'error')
    assert.equal(en.message(turn.notice), label + ' (原始错误 {reason}).')
    assert.equal(translator('zh').message(turn.notice), turn.text)
    assert.deepEqual(describeExecutionError(turn.text, en), {
      title: label,
      detail: '原始错误 {reason}',
    })
  }
  assert.equal(en.record('本次任务已中断。'), 'This task was interrupted.')
  assert.equal(
    en.record('jira/T-1/CASE-0001.md · 工作区已切换。'),
    'jira/T-1/CASE-0001.md · ' + en('error.workspaceChanged'),
  )
})

test('dependency failures retain context through task storage', async () => {
  const deps = dependencyStore(async () =>
    JSON.stringify({ skill: 'missing', cli: 'ready' }),
  )
  await assert.rejects(deps.requireReady(), (error) => {
    const notice = msg('notice.context', {
      context: 'jira/T-1/CASE-0001.md',
      reason: errorNotice(error, 'error.retry'),
    })
    const stored = JSON.parse(JSON.stringify(notice))
    assert.ok(isNotice(stored))
    assert.equal(
      translator('en').message(stored),
      'jira/T-1/CASE-0001.md · The ego-browser skill is missing from this session. Check Environment → Dependencies and try again.',
    )
    assert.equal(translator('zh').message(stored), renderNotice(notice))
    return true
  })
  assert.ok(!isNotice({ key: 'missing.key' }))
  assert.ok(
    !isNotice({ key: 'notice.context', params: { context: 'case.md' } }),
  )
  assert.ok(
    !isNotice({
      key: 'notice.context',
      params: { reason: { key: 'invalid' } },
    }),
  )
})

test('report storage errors include both screenshot and save diagnostics', async () => {
  const session = {
    screenshot: async () => {
      throw Error('no file')
    },
    reports: {
      save: async () => {
        throw new MessageError('error.reportId')
      },
    },
  } as unknown as CheckSession
  const { warning } = await recordResult(
    session,
    {
      id: 'test',
      started: 1,
      task: {
        actions: ['A', 'B'],
        expected: ['1', '2'],
        count: 2,
        platform: 'pc',
        path: 'test.md',
        environment: {
          name: 'test',
          baseURL: 'https://example.com',
          origin: 'https://example.com',
        },
      },
    },
    { status: 'passed', text: '1. PASS a\n2. PASS b' },
  )
  assert.equal(
    translator('en').message(warning),
    'Steps without readable screenshots: 1, 2\nCould not save the report: Report ID conflict.',
  )
  assert.match(
    translator('zh').message(warning),
    /报告保存失败：报告编号冲突。/,
  )
})

test('host commands localize errors with the requesting DSH language', async () => {
  let active = 'zh'
  const ctx = {
    locale: { getSnapshot: () => ({ active }) },
    remote: {
      commands: {
        execute: async (_: string, command: string) => ({
          ok: true,
          value: {
            result: await projectCommand({
              agent: { session: { header: {} } },
              rawInput: command.slice('/caserelay '.length),
            }),
          },
        }),
      },
    },
  } as unknown as ClientContext
  for (const lang of ['zh', 'en', 'ja']) {
    active = lang
    const response = await projectCommand({
      agent: { session: { header: {} } },
      rawInput: '--locale=' + (lang === 'zh' ? 'zh' : 'en') + ' open',
    })
    await assert.rejects(runProjectCommand(ctx, 'test', 'open'), (error) => {
      assert.ok(error instanceof MessageError)
      assert.deepEqual(error.notice, msg('error.openSession'))
      assert.equal(translator(lang).message(error.notice), response.text)
      assert.notEqual(
        translator('zh').message(error.notice),
        translator('en').message(error.notice),
      )
      return true
    })
  }
})

test('receipt validation preserves the step number and required count across locales', () => {
  const runId = '11111111-1234-4000-8888-111111111111'
  const first = { status: 'PASS', actual: '业务观察' }
  for (const [steps, english, chinese] of [
    [
      [first, { status: 'FAIL', actual: '' }],
      'Step 2 needs a valid status and an observation.',
      '第 2 步缺少有效状态或实际观察。',
    ],
    [
      [first],
      'A passing run must include all 3 steps.',
      '全部通过时必须提交全部 3 步。',
    ],
  ] as const) {
    assert.throws(
      () => parseReceipt({ runId, steps }, 3),
      (error) => {
        assert.ok(error instanceof MessageError)
        assert.equal(translator('en').message(error.notice), english)
        assert.equal(translator('zh').message(error.notice), chinese)
        return true
      },
    )
  }
})
