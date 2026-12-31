import { type Notice, errorNotice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  Input,
  Tag,
  IconPlusOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import type { EnvironmentDraft } from '@/types/project'
import type { EnvironmentsPageProps } from '@/types/ui/project'

export function EnvironmentsPage({
  project,
  busy,
  save,
}: EnvironmentsPageProps) {
  const t = useTranslation()
  const [draft, setDraft] = useState<EnvironmentDraft>()
  const [error, setError] = useState<Notice>('')
  function open(value?: EnvironmentDraft) {
    setDraft(value)
    setError('')
  }
  return (
    <>
      <p className="path">{project.root}</p>
      <header>
        <h2>{t('nav.environments')}</h2>
        <Button
          icon={<IconPlusOutlineRegular />}
          variant="outline"
          size="sm"
          disabled={busy || !!draft}
          onClick={() => open({ name: '', baseURL: '', previous: null })}
        >
          {t('env.add')}
        </Button>
      </header>
      {project.environments.map((env) => (
        <div className="row" key={env.name}>
          <Tag tone="neutral">{env.name}</Tag>
          <span>{env.origin}</span>
          <Button
            disabled={busy || !!draft}
            size="sm"
            onClick={() =>
              open({
                name: env.name,
                baseURL: env.baseURL,
                previous: env.baseURL,
              })
            }
          >
            {t('env.change')}
          </Button>
        </div>
      ))}
      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save(draft).then(
              () => open(),
              (e) => setError(errorNotice(e, 'error.save')),
            )
          }}
        >
          <label>
            {t('env.name')}
            <Input
              required
              placeholder={t('env.example')}
              disabled={draft.previous !== null}
              value={draft.name}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  name: e.target.value.trim().toLowerCase(),
                })
              }
            />
          </label>
          <label>
            {t('env.url')}
            <Input
              required
              type="url"
              value={draft.baseURL}
              onChange={(e) =>
                setDraft({ ...draft, baseURL: e.target.value.trim() })
              }
            />
          </label>
          {error && <p role="alert">{t.message(error)}</p>}
          <footer>
            <Button disabled={busy} type="submit" variant="primary">
              {t('env.save')}
            </Button>
            <Button disabled={busy} type="button" onClick={() => open()}>
              {t('common.cancel')}
            </Button>
          </footer>
        </form>
      )}
    </>
  )
}
