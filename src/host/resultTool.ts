import { MessageError, dictionaries } from '@/shared/messages'
import {
  actualInstruction,
  parseReceipt,
  resultToolName,
} from '@/shared/result'
import { storeReceipt } from '@/host/jobs'
import { currentTask } from '@/host/task'
import type { ToolExecution } from '@/types/dsh/host'
import type { Receipt } from '@/types/execution'

export const resultTool = {
  name: resultToolName,
  host: 'independent',
  description:
    '提交当前 CaseRelay 验收或浏览器实测的最终观察。仅在 CaseRelay 明确要求时调用。按顺序提供截至结束或阻塞时的全部步骤，不提交凭据和截图内容。',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['runId', 'steps'],
    properties: {
      runId: { type: 'string', description: '当前 CaseRelay 请求中的 UUID' },
      preconditionBlocked: {
        type: 'string',
        description: '仅在用例第 1 步开始前受阻时填写原因，此时 steps 传 []。',
      },
      cleanupIssue: {
        type: 'string',
        description: '仅在用例数据清理未完成时填写残留和原因。',
      },
      steps: {
        type: 'array',
        description: '仅提交实际执行或受阻的步骤，阻塞后不再追加记录。',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['status', 'actual'],
          properties: {
            status: { type: 'string', enum: ['PASS', 'FAIL', 'BLOCKED'] },
            actual: {
              type: 'string',
              description:
                actualInstruction + '浏览器实测通过时填写实际占位文字。',
            },
          },
        },
      },
    },
  },
  output: {
    schema: { type: 'boolean' },
    render: () => [
      { type: 'text', text: dictionaries.en['command.resultReceived'] },
    ],
    presentationMeta: (args: Receipt) => ({ caserelayResult: args }),
  },
  async execute(args: unknown, exec: ToolExecution) {
    const task = await currentTask(exec)
    const receipt = parseReceipt(args, task.count)
    if (task.kind === 'drafts' || receipt.runId !== task.id)
      throw new MessageError('error.runMismatch')
    const cwd = exec.agent?.session.header?.cwd
    if (task.jobId && cwd && task.count)
      await storeReceipt(cwd, task.jobId, receipt)
    return true
  },
}
