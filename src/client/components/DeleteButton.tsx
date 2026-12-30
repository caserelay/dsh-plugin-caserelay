import {
  Button,
  IconTrashOutlineRegular,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'

type DeleteProps = {
  onConfirm: () => Promise<void>
} & (
  | { kind: '用例' | '报告' | '任务'; title: string; detail: string }
  | { kind: '历史任务'; count: number; kept: number; disabled: boolean }
  | {
      kind: '批量删除'
      subject: '用例' | '报告'
      items: { key: string; title: string; detail: string }[]
      offPage: number
    }
)

export function DeleteButton(props: DeleteProps) {
  // 打开时固定确认文案和回调，避免清空范围随后台进度扩大。
  const [dialog, setDialog] = useState<DeleteProps>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clear = props.kind === '历史任务'
  const action = clear ? '清空' : '删除'
  const batch = props.kind === '批量删除'
  const label = clear
    ? '一键清空任务'
    : batch
      ? '批量删除'
      : '删除' + props.kind

  async function submit() {
    if (!dialog || busy) return
    setBusy(true)
    setError('')
    try {
      await dialog.onConfirm()
      setDialog(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败，请刷新后重试。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button
        size="sm"
        className="delete-entry"
        icon={<IconTrashOutlineRegular />}
        variant={clear || batch ? 'outline' : undefined}
        disabled={
          busy || (clear && props.disabled) || (batch && !props.items.length)
        }
        aria-label={'detail' in props ? label + ' ' + props.detail : undefined}
        onClick={() => {
          setDialog(props)
          setError('')
        }}
      >
        {batch ? `批量删除（${props.items.length}）` : clear ? label : '删除'}
      </Button>
      {dialog && (
        <Modal
          open
          tone="warning"
          title={label}
          closeLabel="关闭"
          onClose={() => {
            if (!busy) setDialog(undefined)
          }}
          footer={
            <>
              <Button
                data-modal-autofocus
                disabled={busy}
                onClick={() => setDialog(undefined)}
              >
                取消
              </Button>
              <Button
                className="caserelay-confirm-delete"
                variant="primary"
                disabled={busy}
                onClick={() => void submit()}
              >
                {busy ? `正在${action}…` : `确认${action}`}
              </Button>
            </>
          }
        >
          <div className="caserelay-delete-content">
            {dialog.kind === '批量删除' ? (
              <>
                <strong>
                  确定删除选中的 {dialog.items.length}
                  {dialog.subject === '报告' ? ' 份报告' : ' 条用例'}吗？
                </strong>
                {dialog.offPage > 0 && (
                  <small>
                    其中 {dialog.offPage}{' '}
                    {dialog.subject === '报告' ? '份' : '条'}
                    不在当前页，请核对删除清单。
                  </small>
                )}
                <ol className="delete-case-list">
                  {dialog.items.map(({ key, title, detail }) => (
                    <li key={key}>
                      {title}
                      <small>{detail}</small>
                    </li>
                  ))}
                </ol>
              </>
            ) : dialog.kind === '历史任务' ? (
              <>
                <strong>
                  确定清空当前项目的 {dialog.count} 条历史任务吗？
                </strong>
                <small>
                  本次操作覆盖所有分页。
                  {dialog.kept > 0 &&
                    `保留 ${dialog.kept} 条尚未结束或仍被复测、重跑引用的任务。`}
                </small>
              </>
            ) : (
              <>
                <strong>
                  确定删除{dialog.kind}「{dialog.title}」吗？
                </strong>
                <small>{dialog.detail}</small>
              </>
            )}
            <p>
              {dialog.kind === '批量删除' && dialog.subject === '报告'
                ? '将删除所选报告及其专属归档截图，更新批次汇总。用例、任务、本地取证和未选报告都会保留。'
                : dialog.kind === '用例' || dialog.kind === '批量删除'
                  ? '将删除用例文件，并解除其他用例对它的关联。业务规则和历史报告会保留。'
                  : dialog.kind !== '报告'
                    ? '将永久删除本地任务文件，包括执行计划和追加提示词。用例、报告、截图和回执都会保留。'
                    : '将删除这份报告及其归档截图。用例、任务记录和其他报告会保留。'}
            </p>
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}
