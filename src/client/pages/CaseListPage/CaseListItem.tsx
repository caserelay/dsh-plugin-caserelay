import { useTranslation } from '@/client/i18n'
import {
  Button,
  Checkbox,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { DeleteButton } from '@/client/components/DeleteButton'
import { CaseReferences } from '@/client/components/CaseReferences'
import { stageOf } from '@/client/utils/caseFilters'
import type { CaseListItemProps } from '@/types/ui/cases'

export function CaseListItem({
  item,
  grouped,
  checked,
  onCheck,
  onOpen,
  onEdit,
  onDelete,
  onCategory,
  onTag,
}: CaseListItemProps) {
  const t = useTranslation()
  const tags = [...new Set(item.tags)]
  const stage = stageOf(item.path)
  return (
    <article className="case-row" data-checked={checked}>
      <Checkbox
        className="case-pick"
        label={t('common.select') + ' ' + item.title}
        title={t('common.select') + ' ' + item.path}
        checked={checked}
        onChange={onCheck}
      />
      <div className="case-heading">
        <h2>
          <button type="button" onClick={onOpen} title={t('case.viewDetails')}>
            {item.title}
          </button>
        </h2>
        <CaseReferences item={item} showJira={!grouped || stage !== 'jira'} />
        {!grouped && (
          <Tag tone={stage === 'jira' ? 'info' : 'success'}>
            {t(`stage.${stage}`)}
          </Tag>
        )}
      </div>
      <div className="case-meta">
        {tags.length > 0 && (
          <div className="case-tags">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-label={t('case.viewTag') + ' ' + tag}
                onClick={() => onTag(tag)}
              >
                <Tag tone="info">{tag}</Tag>
              </button>
            ))}
          </div>
        )}
        {item.createdAt ? (
          <span>
            {t('case.created')}{' '}
            <time dateTime={item.createdAt}>{item.createdAt}</time>
          </span>
        ) : (
          <span>{t('case.unknownDate')}</span>
        )}
        {item.lastUpdated !== undefined && (
          <span>
            {t('case.updated')}{' '}
            <time dateTime={new Date(item.lastUpdated).toISOString()}>
              {t.updatedAt.format(item.lastUpdated)}
            </time>
          </span>
        )}
        <button
          type="button"
          className="case-category"
          aria-label={t('case.viewCategory') + ' ' + item.category}
          onClick={() => onCategory(item.category)}
        >
          <IconFolderOpenOutlineRegular size={14} />
          {item.category}
        </button>
      </div>
      {item.summary && (
        <p className="case-description" title={item.summary}>
          {item.summary}
        </p>
      )}
      <div className="case-actions">
        {!grouped && (
          <Button
            size="sm"
            variant="outline"
            aria-label={t('case.view') + ' ' + item.path}
            onClick={onOpen}
          >
            {t('case.view')}
          </Button>
        )}
        <Button
          size="sm"
          icon={<IconEditOutlineRegular />}
          aria-label={t('common.edit') + ' ' + item.path}
          onClick={onEdit}
        >
          {t('common.edit')}
        </Button>
        <DeleteButton
          kind="case"
          title={item.title}
          detail={item.path}
          onConfirm={onDelete}
        />
      </div>
    </article>
  )
}
