import { AgentTask } from '@/client/components/AgentTask'
import { Button, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useSyncExternalStore } from 'react'
import { browserReady, type BrowserDependencies } from '@/shared/dependencies'
import type { ConnectionPageProps } from '@/types/ui/execution'
import type { CheckSession } from '@/types/execution'

const skillLabels = {
  ready: '可调用',
  missing: '未找到',
  disabled: '未启用',
  unknown: '无法确认',
}
const cliLabels = { ready: '已找到', missing: '未找到', unknown: '无法确认' }

function DependencyList({ result }: { result: BrowserDependencies }) {
  return (
    <div className="dependency-list">
      <section>
        <header>
          <strong>Ego Lite</strong>
          <span>
            <StateDot state={result.cli === 'ready' ? 'done' : 'warning'} />
            {cliLabels[result.cli]}
          </span>
        </header>
        {result.cli === 'ready' ? (
          <p>
            已找到 <code>ego-browser</code> 命令。浏览器会在需要时自动启动。
          </p>
        ) : (
          <>
            <p>
              {result.cli === 'unknown'
                ? '无法检查 DSH 的命令环境。'
                : 'DSH 找不到 ego-browser 命令。'}
              请在运行 DSH 的电脑上
              <a href="https://lite.ego.app/" target="_blank" rel="noreferrer">
                安装 Ego Lite
              </a>
              ，完成首次设置后重启 DSH。
            </p>
            <p>
              已安装时，可在终端运行 <code>ego-browser skill</code>{' '}
              检查命令是否可用，并确认 DSH 的 PATH 包含该命令所在目录。
            </p>
          </>
        )}
      </section>
      <section>
        <header>
          <strong>ego-browser Skill</strong>
          <span>
            <StateDot state={result.skill === 'ready' ? 'done' : 'warning'} />
            {skillLabels[result.skill]}
          </span>
        </header>
        {result.skill === 'ready' && <p>当前 DSH 会话可调用此 Skill。</p>}
        {result.skill === 'disabled' && (
          <p>
            已找到 Skill，但未允许模型调用。请在 DSH 中启用该 Skill
            的模型调用权限，再新建会话。
          </p>
        )}
        {result.skill === 'unknown' && (
          <p>
            无法读取当前会话的 Skill 信息。请确认 DSH 已启用 Skill
            服务，重新打开项目后再检查。
          </p>
        )}
        {result.skill === 'missing' && (
          <>
            <p>
              请在项目根目录运行以下命令，按提示安装到当前项目的{' '}
              <code>.agents/skills</code>，再重新打开 DSH 会话。
            </p>
            <pre>npx skills add citrolabs/ego-lite --skill ego-browser</pre>
            <a
              href="https://github.com/citrolabs/ego-lite#quick-start"
              target="_blank"
              rel="noreferrer"
            >
              查看官方安装说明 ↗
            </a>
          </>
        )}
      </section>
    </div>
  )
}

function CheckPanel({
  session,
  active,
  busy,
}: ConnectionPageProps & { session: CheckSession }) {
  const checks = session.dependencies
  const { result, pending, dialog } = useSyncExternalStore(
    checks.subscribe,
    checks.snapshot,
  )
  useEffect(() => {
    if (active) {
      checks.close()
      void checks.refresh()
    }
  }, [active, checks])
  const ready = result && browserReady(result)
  const refresh = (
    <Button
      variant="outline"
      disabled={pending || busy}
      onClick={() => void checks.refresh()}
    >
      {pending ? '检查中…' : '重新检查'}
    </Button>
  )
  return (
    <>
      <section hidden={!active} aria-label="依赖检查" id="cr-check-panel">
        <header>
          <h2>依赖检查</h2>
          {refresh}
        </header>
        <p>
          执行用例和读取 Jira 工单需要以下依赖。使用正文或附件生成用例时可跳过。
        </p>
        <div aria-live="polite" aria-busy={pending}>
          {result ? (
            <DependencyList result={result} />
          ) : (
            <p>正在检查当前会话…</p>
          )}
        </div>
        <AgentTask busy={busy || pending || !ready} session={session} />
      </section>
      {!active && dialog && result && (
        <Modal
          open
          className="caserelay-panel caserelay-dependencies"
          title={ready ? '依赖已就绪' : '请检查浏览器依赖'}
          closeLabel="关闭"
          onClose={checks.close}
          footer={
            <>
              <Button onClick={checks.close}>
                {ready ? '返回继续' : '关闭'}
              </Button>
              {!ready && refresh}
            </>
          }
        >
          <DependencyList result={result} />
          {ready && <p>请返回原页面重新提交或继续任务。</p>}
        </Modal>
      )}
    </>
  )
}

export function ConnectionPage({ session, busy, active }: ConnectionPageProps) {
  if (!session) return active ? <p>请先在 DSH 中打开项目会话。</p> : null
  return <CheckPanel session={session} busy={busy} active={active} />
}
