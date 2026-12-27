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
  const [draft, setDraft] = useState<EnvironmentDraft>()
  const [error, setError] = useState('')
  function open(value?: EnvironmentDraft) {
    setDraft(value)
    setError('')
  }
  return (
    <>
      <p className="path">{project.root}</p>
      <header>
        <h2>测试环境</h2>
        <Button
          icon={<IconPlusOutlineRegular />}
          variant="outline"
          size="sm"
          disabled={busy || !!draft}
          onClick={() => open({ name: '', baseURL: '', previous: null })}
        >
          添加环境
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
            修改网址
          </Button>
        </div>
      ))}
      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save(draft).then(
              () => open(),
              (e) => setError(e.message),
            )
          }}
        >
          <label>
            环境名称
            <Input
              required
              placeholder="例如 ft 或 pre"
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
            环境网址
            <Input
              required
              type="url"
              value={draft.baseURL}
              onChange={(e) =>
                setDraft({ ...draft, baseURL: e.target.value.trim() })
              }
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <footer>
            <Button disabled={busy} type="submit" variant="primary">
              保存环境
            </Button>
            <Button disabled={busy} type="button" onClick={() => open()}>
              取消
            </Button>
          </footer>
        </form>
      )}
    </>
  )
}
