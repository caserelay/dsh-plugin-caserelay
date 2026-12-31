import { useTranslation } from '@/client/i18n'
import {
  IconFolderOpenOutlineRegular,
  SegmentedControl,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { ChoiceInput } from '@/client/components/ChoiceInput'
import { textOptions } from '@/client/utils/caseFilters'
import type { CaseTargetProps } from '@/types/ui/cases'

export function CaseDestination({
  target,
  folders,
  change,
  locked,
  busy,
  children,
}: CaseTargetProps) {
  const t = useTranslation()
  const stageId = useId()
  const tabId = stageId + '-' + target.stage
  return (
    <>
      <div className="case-stage">
        <span>{t('case.stage')}</span>
        {locked ? (
          <Tag>{t(`stage.${target.stage}`)}</Tag>
        ) : (
          <SegmentedControl
            id={stageId}
            label={t('case.stage')}
            value={target.stage}
            options={[
              { value: 'jira', label: t('stage.jira') },
              { value: 'regression', label: t('stage.regression') },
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
          <div
            className="editor-folders"
            role="group"
            aria-label={t('case.regressionFolder')}
          >
            <CaseFolders
              target={target}
              folders={folders}
              change={change}
              busy={busy}
            />
            <p className="folder-preview">
              <IconFolderOpenOutlineRegular size={15} />
              {t('case.folder')}
              <span>
                regression<span>/</span>
                {target.module || <span>{t('case.module')}</span>}
                <span>/</span>
                {target.feature || <span>{t('case.feature')}</span>}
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
  const t = useTranslation()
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
        label={t('case.module')}
        help={t('case.moduleHelp')}
        placeholder={
          modules.length ? t('case.moduleSelect') : t('case.moduleEnter')
        }
        disabled={busy}
        options={modules}
        value={target.module}
        onChange={(module) => change({ ...target, module, feature: '' })}
      />
      <ChoiceInput
        folder
        key={target.module}
        label={t('case.featureName')}
        help={t('case.featureHelp')}
        placeholder={
          !target.module
            ? t('case.moduleFirst')
            : features.length
              ? t('case.featureSelect')
              : t('case.featureEnter')
        }
        disabled={busy}
        options={features}
        value={target.feature}
        onChange={(feature) => change({ ...target, feature })}
      />
    </div>
  )
}
