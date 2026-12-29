import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { ChoiceInput } from '@/client/components/ChoiceInput'
import { FilterMenu } from '@/client/components/FilterMenu'
import { stageLabels, textOptions } from '@/client/utils/caseFilters'
import type { CaseTargetProps } from '@/types/ui/cases'

export function CaseDestination({
  target,
  folders,
  change,
  locked,
  busy,
  children,
}: CaseTargetProps) {
  const paths = folders.map((folder) => folder.split('/'))
  const modules = textOptions(paths.map((parts) => parts[1]))
  const features = textOptions(
    paths
      .filter((parts) => parts[1] === target.module && parts[2])
      .map((parts) => parts[2]),
  )
  return (
    <>
      <div className="batch-tools case-stage">
        <b>测试阶段</b>
        {locked || busy ? (
          <Tag>{stageLabels[target.stage]}</Tag>
        ) : (
          <FilterMenu
            label="测试阶段"
            clearable={false}
            options={Object.values(stageLabels)}
            value={stageLabels[target.stage]}
            onChange={(value) =>
              change({
                ...target,
                stage: value === stageLabels.jira ? 'jira' : 'regression',
              })
            }
          />
        )}
        {children}
      </div>
      {target.stage === 'regression' && (
        <>
          <div className="case-folders">
            <ChoiceInput
              folder
              label="业务模块"
              placeholder="选择或输入，如 tasks"
              disabled={busy}
              options={modules}
              value={target.module}
              onChange={(module) => change({ ...target, module, feature: '' })}
            />
            <ChoiceInput
              folder
              key={target.module}
              label="子功能"
              placeholder="选择或输入，如 edit-title"
              disabled={busy}
              options={features}
              value={target.feature}
              onChange={(feature) => change({ ...target, feature })}
            />
          </div>
          <p>可选已有目录，或用小写英文、数字和连字符新建。</p>
        </>
      )}
    </>
  )
}
