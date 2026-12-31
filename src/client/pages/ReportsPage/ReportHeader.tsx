import { originalText } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  IconChevronRightOutlineRegular,
  IconRefreshOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { ExecutionMeta } from '@/client/components/ExecutionMeta'
import { ExecutionTitle } from '@/client/components/ExecutionTitle'
import { ReportVerdict } from '@/client/components/ReportVerdict'
import { summarizeOutcomes } from '@/shared/reports'
import { acceptanceOverview } from '@/shared/retests'
import type { ReportGroupProps } from '@/types/ui/reports'

type HeaderProps = Pick<
  ReportGroupProps,
  'rows' | 'index' | 'exceptions' | 'jump'
>

export function ReportHeader({ rows, index, exceptions, jump }: HeaderProps) {
  const t = useTranslation()
  const {
    batch,
    batchId,
    environment,
    platform,
    total,
    retest,
    originalBatchId,
  } = rows[0]
  const root = index.originals.get(retest?.batch ?? batch)
  // 单条复测仍使用原任务的范围，整组结论不能只统计这次重跑的用例。
  const single = root?.kind === 'single' || rows[0].source === 'script'
  const shortId = batchId?.slice(-8) ?? batch.slice(0, 8)
  const fallbackTitle = originalText('run.batchId') + ' ' + shortId
  const title = single
    ? retest
      ? originalText('run.singleRetest')
      : originalText('run.single')
    : (root?.title ?? fallbackTitle)
  const overview =
    root && !single ? acceptanceOverview(root, index, t) : undefined
  const hasRetests = rows.some(
    (r) => (index.byReport.get(r.id)?.attempts.length ?? 0) > 1,
  )
  const showRun =
    !single && !exceptions && (!!retest || (total > 1 && (!root || hasRetests)))
  const incomplete = !exceptions && rows.length < total
  return (
    <header className="report-overview">
      <div className="report-identity">
        <ExecutionTitle
          title={title}
          hint={title === fallbackTitle ? (batchId ?? batch) : undefined}
        />
        <ExecutionMeta
          environment={environment}
          platform={platform}
          timestamp={rows[rows.length - 1].started}
          batch={
            title === fallbackTitle || rows[0].source === 'script'
              ? undefined
              : { id: batchId ?? batch, shortId }
          }
        />
      </div>
      {overview && (
        <ReportVerdict overview={overview} latest={!!retest || hasRetests} />
      )}
      {(showRun || incomplete || (overview && retest)) && (
        <div className="report-run">
          {showRun && (
            <>
              <strong>
                {retest && <IconRefreshOutlineRegular size={14} />}
                {retest
                  ? t('report.thisRetest')
                  : hasRetests
                    ? t('report.first')
                    : t('report.thisRun')}
              </strong>
              <span>
                {rows.every((row) => row.status === 'passed')
                  ? t('report.passed', { count: rows.length })
                  : summarizeOutcomes(rows, false, t).summary}
              </span>
            </>
          )}
          {incomplete && (
            <span>
              {t('report.recorded')} {rows.length} / {total}
            </span>
          )}
          {overview && retest && (
            <button
              type="button"
              className="case-title-link"
              onClick={() => jump(retest.original)}
            >
              {t('report.originalBatch')}
              {originalBatchId?.slice(-8) ?? retest.batch.slice(0, 8)}
              <IconChevronRightOutlineRegular size={14} />
            </button>
          )}
        </div>
      )}
    </header>
  )
}
