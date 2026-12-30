import {
  Button,
  Checkbox,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { DeleteButton } from '@/client/components/DeleteButton'
import { CaseReferences } from '@/client/components/CaseReferences'
import { stageLabels, stageOf } from '@/client/utils/caseFilters'
import type { CaseListItemProps } from '@/types/ui/cases'

const updateTime = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'Asia/Shanghai',
  hour12: false,
})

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
  const tags = [...new Set(item.tags)]
  const stage = stageOf(item.path)
  return (
    <article className="case-row" data-checked={checked}>
      <Checkbox
        className="case-pick"
        label={'选择 ' + item.title}
        title={'选择 ' + item.path}
        checked={checked}
        onChange={onCheck}
      />
      <div className="case-heading">
        <h2>
          <button type="button" onClick={onOpen} title="查看用例详情">
            {item.title}
          </button>
        </h2>
        <CaseReferences item={item} showJira={!grouped || stage !== 'jira'} />
        {!grouped && (
          <Tag tone={stage === 'jira' ? 'info' : 'success'}>
            {stageLabels[stage]}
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
                aria-label={'查看标签 ' + tag}
                onClick={() => onTag(tag)}
              >
                <Tag tone="info">{tag}</Tag>
              </button>
            ))}
          </div>
        )}
        {item.createdAt ? (
          <span>
            创建于 <time dateTime={item.createdAt}>{item.createdAt}</time>
          </span>
        ) : (
          <span>日期未记录</span>
        )}
        {item.lastUpdated !== undefined && (
          <span>
            最后更新{' '}
            <time dateTime={new Date(item.lastUpdated).toISOString()}>
              {updateTime.format(item.lastUpdated)}
            </time>
          </span>
        )}
        <button
          type="button"
          className="case-category"
          aria-label={'查看分类 ' + item.category}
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
            aria-label={'查看用例 ' + item.path}
            onClick={onOpen}
          >
            查看用例
          </Button>
        )}
        <Button
          size="sm"
          icon={<IconEditOutlineRegular />}
          aria-label={'编辑 ' + item.path}
          onClick={onEdit}
        >
          编辑
        </Button>
        <DeleteButton
          kind="用例"
          title={item.title}
          detail={item.path}
          onConfirm={onDelete}
        />
      </div>
    </article>
  )
}
