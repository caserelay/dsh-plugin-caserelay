import type { CheckSession } from '../dsh/session'
import { useState, useEffect } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import styles from '../styles/panel.scss?inline'
import type { Project } from '../dsh/project'
import { CreateProjectForm } from './CreateProjectForm'
import { EnvironmentList } from './EnvironmentList'
import { EgoLiteCheck } from './EgoLiteCheck'

interface Props {
  available: boolean
  request: (command: string) => Promise<Project>
  check?: CheckSession
}

export function CaseRelayPanel({ available, request, check }: Props) {
  const [project, setProject] = useState<Project>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '连接失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  function loadProject(command: string) {
    return perform(async () => setProject(await request(command)))
  }

  // Main keys the panel by session so switching workspaces resets all form state.
  useEffect(() => {
    if (available) void loadProject('open')
  }, [])

  return (
    <div className="caserelay-panel">
      <style>{styles}</style>
      <main>
        <header>
          <strong>CaseRelay</strong>
          {available && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => loadProject('open')}
            >
              重新读取
            </Button>
          )}
        </header>
        {error && <p role="alert">{error}</p>}
        {!available ? (
          <section>
            <h1>打开测试工作区</h1>
            <p>
              在 Harness 中选择一个本地文件夹并打开会话，然后返回
              CaseRelay。新项目可以选择空文件夹。
            </p>
          </section>
        ) : project ? (
          <section>
            <h1>{project.site || '创建测试项目'}</h1>
            <p className="path">{project.root}</p>
            {project.site ? (
              <EnvironmentList environments={project.environments} />
            ) : (
              <CreateProjectForm
                busy={busy}
                onCreate={(data) =>
                  loadProject('create ' + JSON.stringify(data))
                }
              />
            )}
          </section>
        ) : (
          busy && <p role="status">正在读取项目…</p>
        )}
        {check && <EgoLiteCheck busy={busy} session={check} />}
      </main>
    </div>
  )
}
