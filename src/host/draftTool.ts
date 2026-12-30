import { draftPayload, draftToolName } from '@/shared/drafts'
import { caseFile, platformOptions } from '@/shared/cases'
import { currentTask } from '@/host/task'
import type { ToolExecution } from '@/types/dsh/host'
import type { DraftPayload } from '@/types/generation'

const text = { type: 'string' }
const list = { type: 'array', items: text }

export const draftTool = {
  name: draftToolName,
  host: 'independent',
  description:
    '根据 Jira 工单、PRD 或测试清单，为当前 CaseRelay 生成任务提交全部用例草稿和待确认事项。仅预览，不写文件。无可生成的用例时提交空 cases。',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['runId', 'cases', 'questions'],
    properties: {
      runId: { type: 'string', description: '生成任务的 UUID' },
      questions: {
        ...list,
        description: '需求疑问或无法读取工单的原因，无疑问时传空数组',
      },
      cases: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'steps'],
          properties: {
            file: {
              type: 'string',
              description:
                '新增时留空，修改时仅填写目标目录已有文件名，例如 CASE-0001.md',
            },
            title: text,
            category: text,
            summary: text,
            tags: list,
            platforms: {
              type: 'array',
              items: { type: 'string', enum: [...platformOptions] },
            },
            preconditions: text,
            data: text,
            evidence: text,
            cleanup: text,
            steps: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['action', 'expected'],
                properties: { action: text, expected: text },
              },
            },
          },
        },
      },
    },
  },
  output: {
    schema: { type: 'boolean' },
    render: () => [
      { type: 'text', text: '草稿已提交到 CaseRelay 面板，等待用户选择保存。' },
    ],
    presentationMeta: (args: DraftPayload) => ({ caserelayDrafts: args }),
  },
  async execute(args: unknown, exec: ToolExecution) {
    const task = await currentTask(exec)
    if (task.kind !== 'drafts') throw new Error('仅在生成用例任务中提交草稿。')
    const { cases } = draftPayload(args, task.id)
    for (const [index, row] of cases.entries()) {
      if (
        row.file !== undefined &&
        row.file !== '' &&
        (typeof row.file !== 'string' || !caseFile.test(row.file))
      )
        throw new Error(
          '第 ' + (index + 1) + ' 条草稿请仅填写已有文件名，不要包含路径。',
        )
      if (
        typeof row.title !== 'string' ||
        !row.title.trim() ||
        !Array.isArray(row.steps) ||
        !row.steps.length ||
        !row.steps.every(
          (step) =>
            typeof step?.action === 'string' &&
            step.action.trim() &&
            typeof step.expected === 'string' &&
            step.expected.trim(),
        )
      )
        throw new Error(
          '请补全第 ' + (index + 1) + ' 条草稿的标题、操作和预期。',
        )
    }
    return true
  },
}
