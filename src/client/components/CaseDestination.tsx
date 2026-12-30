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
          <CaseFolders
            target={target}
            folders={folders}
            change={change}
            busy={busy}
          />
          <p>可选已有目录，或用小写英文、数字和连字符新建。</p>
        </>
      )}
    </>
  )
}

export function CaseFolders({
  target,
  folders,
  change,
  busy,
  showHelp,
}: Pick<CaseTargetProps, 'target' | 'folders' | 'change' | 'busy'> & {
  showHelp?: boolean
}) {
  const paths = folders.map((folder) => folder.split('/'))
  const modules = textOptions(paths.map((parts) => parts[1]))
  const features = textOptions(
    paths
      .filter((parts) => parts[1] === target.module && parts[2])
      .map((parts) => parts[2]),
  )
  return (
    <div className="case-folders">
      <ChoiceInput
        folder
        label="业务模块"
        help={
          showHelp
            ? '选择已有模块或输入新目录名，例如 tasks。目录名可用小写英文和数字，单词间用连字符分隔。'
            : undefined
        }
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
        help={
          showHelp
            ? '选择该模块下的子目录，或输入新名称，例如 edit-title。切换业务模块后需要重新选择。'
            : undefined
        }
        placeholder="选择或输入，如 edit-title"
        disabled={busy}
        options={features}
        value={target.feature}
        onChange={(feature) => change({ ...target, feature })}
      />
    </div>
  )
}
