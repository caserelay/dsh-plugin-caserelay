import { useTranslation } from '@/client/i18n'
import { useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { CreateProjectFormProps } from '@/types/ui/project'

export function CreateProjectForm({ busy, onCreate }: CreateProjectFormProps) {
  const t = useTranslation()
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
        {t('project.name')}
        <Input
          value={site}
          onChange={(e) => setSite(e.target.value)}
          placeholder={t('project.example')}
          maxLength={80}
          required
        />
      </label>
      <label>
        {t('project.devUrl')}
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
          {t('project.create')}
        </Button>
      </footer>
    </form>
  )
}
