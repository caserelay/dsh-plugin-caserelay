import { MessageError, dictionaries } from '@/shared/messages'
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
    '为当前 CaseRelay 生成任务一次提交完整用例草稿和待确认事项。仅预览，不写文件。无可生成的用例时提交空 cases。',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['runId', 'cases', 'questions'],
    properties: {
      runId: { type: 'string', description: '生成任务的 UUID' },
      questions: {
        ...list,
        description:
          '待补齐的变体逐条注明执行编号或来源位置、缺失内容和已知解除条件。也可填写需求疑问、读取异常，无疑问时传空数组',
      },
      cases: {
        type: 'array',
        description:
          '只提交操作与预期完整的用例。不同执行编号分别生成，标题区分变体，摘要保留原执行编号。',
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
      { type: 'text', text: dictionaries.en['command.draftReceived'] },
    ],
    presentationMeta: (args: DraftPayload) => ({ caserelayDrafts: args }),
  },
  async execute(args: unknown, exec: ToolExecution) {
    const task = await currentTask(exec)
    if (task.kind !== 'drafts') throw new MessageError('error.draftTaskOnly')
    const { cases } = draftPayload(args, task.id)
    for (const [index, row] of cases.entries()) {
      if (
        row.file !== undefined &&
        row.file !== '' &&
        (typeof row.file !== 'string' || !caseFile.test(row.file))
      )
        throw new MessageError('error.draftFileOnly', { index: index + 1 })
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
        throw new MessageError('error.draftRequired', { index: index + 1 })
    }
    return true
  },
}
