import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CreateProjectForm } from '@/client/pages/WelcomePage/CreateProjectForm'
import type { WelcomePageProps } from '@/types/ui/project'

export function WelcomePage({
  current,
  actions,
  finish,
  renderFactorySlot,
}: WelcomePageProps) {
  const [mode, setMode] = useState<'home' | 'create' | 'open'>('home')
  const [path, setPath] = useState(current?.site ? '' : current?.root || '')
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : '打开项目失败，请重试。')
    } finally {
      setBusy(false)
    }
  }
  function choose(folder: string) {
    setPicking(false)
    setError('')
    if (mode === 'create') setPath(folder)
    else void perform(async () => finish(await actions.open(folder)))
  }
  return (
    <>
      {picking &&
        renderFactorySlot(
          'directory.browser',
          {
            open: true,
            busy,
            onPicked: choose,
            onCancel: () => setPicking(false),
            onError: (message) => {
              setPicking(false)
              setError(message)
            },
          },
          {
            fallback: (
              <div role="alert">
                当前 DSH 未提供目录选择器，请检查工作区访问权限。
                <Button onClick={() => setPicking(false)}>返回</Button>
              </div>
            ),
          },
        )}
      <section className="welcome">
        {mode === 'home' ? (
          <>
            <h1>开始使用 CaseRelay</h1>
            <p>创建或打开本地项目，也可以先用示例熟悉用例管理和验收流程。</p>
            <div className="choice">
              <div>
                <h2>创建测试项目</h2>
                <p>填写项目名称和测试网址，开始编写用例。</p>
              </div>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setMode('create')
                }}
              >
                创建项目
              </Button>
            </div>
            <div className="choice">
              <div>
                <h2>打开已有项目</h2>
                <p>从本机或 DSH 工作区读取环境和用例。</p>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setMode('open')
                }}
              >
                打开项目
              </Button>
            </div>
            <div className="choice demo">
              <div>
                <h2>
                  TodoMVC 示例 <Tag tone="info">21 条用例</Tag>
                </h2>
                <p>包含新增、编辑和筛选待办等场景。再次打开会保留修改。</p>
                <small>保存位置 · {actions.demoLocation(current?.root)}</small>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  perform(async () => finish(await actions.demo(current?.root)))
                }
              >
                一键体验
              </Button>
            </div>
          </>
        ) : (
          <>
            <header>
              <h2>{mode === 'create' ? '创建测试项目' : '打开已有项目'}</h2>
              <Button
                disabled={busy}
                onClick={() => {
                  setPicking(false)
                  setMode('home')
                  setError('')
                }}
              >
                返回
              </Button>
            </header>
            <p>
              {mode === 'create'
                ? '请选择保存位置，建议使用空文件夹。'
                : '请选择包含 config/env 的项目根目录。'}
            </p>
            {mode === 'create' && path && <p className="path">{path}</p>}
            <Button
              variant="outline"
              disabled={busy || picking}
              onClick={() => {
                setError('')
                setPicking(true)
              }}
            >
              选择文件夹
            </Button>
            {mode === 'create' && path && (
              <CreateProjectForm
                busy={busy}
                onCreate={(data) =>
                  perform(async () =>
                    finish(
                      await actions.open(
                        path,
                        'create ' + JSON.stringify(data),
                      ),
                    ),
                  )
                }
              />
            )}
            {mode === 'open' &&
              actions.recent().map((w) => (
                <div className="row" key={w.workspaceId}>
                  <div>
                    <b>{w.title}</b>
                    <p>{w.path}</p>
                  </div>
                  <Button disabled={busy} onClick={() => choose(w.path)}>
                    打开
                  </Button>
                </div>
              ))}
          </>
        )}
        {busy && <p role="status">正在准备项目…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  )
}
