import { useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'

interface Props {
  busy: boolean
  onCreate: (data: { site: string; baseURL: string }) => void
}

export function CreateProjectForm({ busy, onCreate }: Props) {
  const [site, setSite] = useState('')
  const [baseURL, setBaseURL] = useState('')

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onCreate({ site: site.trim(), baseURL: baseURL.trim() })
      }}
    >
      <label>
        项目名称
        <Input
          value={site}
          onChange={(e) => setSite(e.target.value)}
          placeholder="例如 TodoMVC"
          maxLength={80}
          required
        />
      </label>
      <label>
        开发环境网址
        <Input
          type="url"
          value={baseURL}
          onChange={(e) => setBaseURL(e.target.value)}
          placeholder="https://"
          required
        />
      </label>
      <footer>
        <Button
          variant="primary"
          type="submit"
          disabled={busy || !site.trim() || !baseURL.trim()}
        >
          创建项目
        </Button>
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            setSite('TodoMVC')
            setBaseURL('https://demo.playwright.dev/todomvc/#/')
          }}
        >
          填入 TodoMVC 示例
        </Button>
      </footer>
    </form>
  )
}
