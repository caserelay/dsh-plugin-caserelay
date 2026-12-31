import { groupByDirectory } from '@/client/utils/caseFilters'
import type { CaseStageListProps } from '@/types/ui/cases'

export function CaseStageList({
  rows,
  renderRow,
  renderGroupAction,
}: CaseStageListProps) {
  return Array.from(groupByDirectory(rows), ([directory, items]) => {
    const url = items[0].path.startsWith('jira/')
      ? items.find((item) => item.jiraUrl)?.jiraUrl
      : undefined
    return (
      <section className="case-group" key={directory} aria-label={directory}>
        <header>
          <strong>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {directory} ↗
              </a>
            ) : (
              directory
            )}
          </strong>
          <div className="group-actions">
            {renderGroupAction(directory, items.length)}
          </div>
        </header>
        {items.map(renderRow)}
      </section>
    )
  })
}
