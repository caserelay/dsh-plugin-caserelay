import {
  IconFolderOpenOutlineRegular,
  SegmentedControl,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { ChoiceInput } from '@/client/components/ChoiceInput'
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
  const stageId = useId()
  const tabId = stageId + '-' + target.stage
  return (
    <>
      <div className="case-stage">
        <span>测试阶段</span>
        {locked ? (
          <Tag>{stageLabels[target.stage]}</Tag>
        ) : (
          <SegmentedControl
            id={stageId}
            label="测试阶段"
            value={target.stage}
            options={[
              { value: 'jira', label: stageLabels.jira },
              { value: 'regression', label: stageLabels.regression },
            ]}
            disabled={busy}
            onChange={(stage) => change({ ...target, stage })}
          />
        )}
      </div>
      <div
        className="case-destination"
        role={locked ? undefined : 'tabpanel'}
        id={locked ? undefined : tabId + '-panel'}
        aria-labelledby={locked ? undefined : tabId}
      >
        {target.stage === 'regression' && (
          <div className="editor-folders" role="group" aria-label="回归目录">
            <CaseFolders
              target={target}
              folders={folders}
              change={change}
              busy={busy}
            />
            <p className="folder-preview">
              <IconFolderOpenOutlineRegular size={15} />
              保存目录
              <span>
                regression<span>/</span>
                {target.module || <span>业务模块</span>}
                <span>/</span>
                {target.feature || <span>子功能</span>}
              </span>
            </p>
          </div>
        )}
        {children}
      </div>
    </>
  )
}

export function CaseFolders({
  target,
  folders,
  change,
  busy,
}: Pick<CaseTargetProps, 'target' | 'folders' | 'change' | 'busy'>) {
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
        help="选择已有模块，或输入新的模块名。可用小写字母和数字，单词之间用连字符分隔，例如 order-list。"
        placeholder={
          modules.length ? '选择或输入模块名，如 tasks' : '输入模块名，如 tasks'
        }
        disabled={busy}
        options={modules}
        value={target.module}
        onChange={(module) => change({ ...target, module, feature: '' })}
      />
      <ChoiceInput
        folder
        key={target.module}
        label="子功能名"
        help="选择模块下已有的子功能，或用小写字母、数字和连字符新建。切换业务模块后需重新选择子功能。"
        placeholder={
          !target.module
            ? '请先选择或输入业务模块'
            : features.length
              ? '选择或输入子功能名，如 edit-title'
              : '输入子功能名，如 edit-title'
        }
        disabled={busy}
        options={features}
        value={target.feature}
        onChange={(feature) => change({ ...target, feature })}
      />
    </div>
  )
}
