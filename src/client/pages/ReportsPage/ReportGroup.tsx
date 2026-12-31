import { useTranslation } from '@/client/i18n'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useRef } from 'react'
import { useCatalog } from '@/client/hooks/useCases'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths } from '@/client/router/routes'
import { canRetest } from '@/shared/retests'
import { ReportHeader } from './ReportHeader'
import { ReportRow } from './ReportRow'
import { RetestForm } from './RetestForm'
import { ReportCheck } from './ReportSelection'
import type { ReportGroupProps } from '@/types/ui/reports'

export function ReportGroup({
  rows,
  visible,
  selection,
  index,
  queue,
  session,
  exceptions,
  jump,
  targetId,
  expand,
}: ReportGroupProps) {
  const t = useTranslation()
  const { navigate } = useProjectRouter()
  const { casePaths, loading } = useCatalog()
  const group = useRef<HTMLElement>(null)
  function started() {
    if (!group.current) return
    setConfirm([])
    selection.toggle(preview, false)
    if (!group.current.closest('[hidden]')) navigate(paths.tasks)
  }
  const [confirm, setConfirm] = useState<string[]>([])
  const candidates = visible.filter(
    (r) => casePaths.has(r.path) && canRetest(r, index.byReport.get(r.id)),
  )
  const selected = candidates.filter((r) => selection.selected.has(r))
  const preview = candidates.filter((r) => confirm.includes(r.id))
  const pending = confirm.length > 0 && preview.length === confirm.length

  return (
    <section className="report-group" ref={group}>
      <ReportHeader
        rows={rows}
        index={index}
        exceptions={exceptions}
        jump={jump}
      />
      {exceptions && !pending && candidates.length > 0 && (
        <div className="retest-tools">
          <ReportCheck
            selection={selection}
            items={candidates}
            label={t('retest.select', { count: candidates.length })}
          />
          <Button
            size="sm"
            variant="primary"
            disabled={!selected.length}
            onClick={() => setConfirm(selected.map((r) => r.id))}
          >
            {t('retest.selected', { count: selected.length })}
          </Button>
        </div>
      )}
      {pending && (
        <RetestForm
          key={confirm.join(',')}
          reports={preview}
          queue={queue}
          index={index}
          started={started}
          cancel={() => setConfirm([])}
        />
      )}
      <div>
        {visible.map((report, rowIndex) => {
          const history = index.byReport.get(report.id)
          return (
            <ReportRow
              key={report.id}
              sequence={rowIndex + 1}
              report={report}
              session={session}
              history={history}
              exceptions={exceptions}
              jump={jump}
              target={targetId === report.id}
              expand={expand}
              checked={selection.selected.has(report)}
              onCheck={(value) => selection.toggle([report], value)}
              onRetest={() => setConfirm([report.id])}
              caseExists={loading ? undefined : casePaths.has(report.path)}
              onDelete={async () => {
                await session.reports.remove(report)
                setConfirm([])
                selection.toggle([report], false)
                await queue.reload()
              }}
            />
          )
        })}
      </div>
    </section>
  )
}
