import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconTrashOutlineRegular,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'

type DeleteProps = {
  onConfirm: () => Promise<void>
} & (
  | { kind: 'case' | 'report' | 'task'; title: string; detail: string }
  | { kind: 'history'; count: number; kept: number; disabled: boolean }
  | {
      kind: 'bulk'
      subject: 'case' | 'report'
      items: { key: string; title: string; detail: string }[]
      offPage: number
    }
)

export function DeleteButton(props: DeleteProps) {
  const t = useTranslation()
  // 打开时固定确认文案和回调，避免清空范围随后台进度扩大。
  const [dialog, setDialog] = useState<DeleteProps>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Notice>('')
  const clear = props.kind === 'history'

  const batch = props.kind === 'bulk'
  const label = clear
    ? t('delete.clearHistory')
    : batch
      ? t('delete.bulk')
      : t(`delete.${props.kind}`)

  async function submit() {
    if (!dialog || busy) return
    setBusy(true)
    setError('')
    try {
      await dialog.onConfirm()
      setDialog(undefined)
    } catch (e) {
      setError(errorNotice(e, 'error.delete'))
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
        {batch
          ? t('common.count', { label, count: props.items.length })
          : clear
            ? label
            : t('common.delete')}
      </Button>
      {dialog && (
        <Modal
          open
          tone="warning"
          title={label}
          closeLabel={t('common.close')}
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
                {t('common.cancel')}
              </Button>
              <Button
                className="caserelay-confirm-delete"
                variant="primary"
                disabled={busy}
                onClick={() => void submit()}
              >
                {clear
                  ? t(busy ? 'delete.clearing' : 'delete.confirmClear')
                  : t(busy ? 'delete.progress' : 'delete.accept')}
              </Button>
            </>
          }
        >
          <div className="caserelay-delete-content">
            {dialog.kind === 'bulk' ? (
              <>
                <strong>
                  {t(
                    dialog.subject === 'report'
                      ? 'delete.selectedReports'
                      : 'delete.selectedCases',
                    { count: dialog.items.length },
                  )}
                </strong>
                {dialog.offPage > 0 && (
                  <small>
                    {t('delete.offPage', { count: dialog.offPage })}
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
            ) : dialog.kind === 'history' ? (
              <>
                <strong>{t('delete.history', { count: dialog.count })}</strong>
                <small>
                  {t('delete.allPages')}
                  {dialog.kept > 0 && t('delete.kept', { count: dialog.kept })}
                </small>
              </>
            ) : (
              <>
                <strong>
                  {t(
                    dialog.kind === 'case'
                      ? 'delete.confirmCase'
                      : dialog.kind === 'task'
                        ? 'delete.confirmTask'
                        : 'delete.confirmReport',
                    { title: dialog.title },
                  )}
                </strong>
                <small>{dialog.detail}</small>
              </>
            )}
            <p>
              {dialog.kind === 'bulk' && dialog.subject === 'report'
                ? t('delete.reportsHint')
                : dialog.kind === 'case' || dialog.kind === 'bulk'
                  ? t('delete.casesHint')
                  : dialog.kind !== 'report'
                    ? t('delete.tasksHint')
                    : t('delete.reportHint')}
            </p>
            {error && <p role="alert">{t.message(error)}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}
