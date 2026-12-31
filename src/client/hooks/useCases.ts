import { type Notice, errorNotice, MessageError } from '@/shared/messages'
import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import type { CaseItem, CaseStore, RuleFile } from '@/types/cases'
import type { Project } from '@/types/project'

export function useCases(store: CaseStore | undefined, project: Project) {
  const [library, setLibrary] = useState<RuleFile[]>([])
  const [ruleErrors, setRuleErrors] = useState<Notice[]>([])
  const [folders, setFolders] = useState<string[]>([])
  const [items, setItems] = useState<CaseItem[]>([])
  const casePaths = useMemo(
    () => new Set(items.map((item) => item.path)),
    [items],
  )
  const [errors, setErrors] = useState<Notice[]>([])
  const [message, setMessage] = useState<Notice>('')
  const [revision, refresh] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!store) return
    let stale = false
    setLoading(true)
    store
      .load()
      .then(
        (data) => {
          if (!stale) {
            setLibrary(data.library)
            setRuleErrors(data.ruleErrors)
            setFolders(data.folders)
            setItems(data.items)
            setErrors(data.errors)
          }
        },
        (e) => {
          if (!stale) {
            setLibrary([])
            setRuleErrors([errorNotice(e, 'error.reading')])
            setFolders([])
            setItems([])
            setErrors([errorNotice(e, 'error.reading')])
          }
        },
      )
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [store, revision, project])
  function saved(msg?: Notice) {
    setMessage(msg || '')
    if (msg) refresh((n) => n + 1)
  }
  return {
    library,
    ruleErrors,
    folders,
    items,
    casePaths,
    errors,
    loading,
    message,
    saved,
  }
}

export const CaseContext = createContext<ReturnType<typeof useCases> | null>(
  null,
)
export function useCatalog() {
  const data = useContext(CaseContext)
  if (!data) throw new MessageError('error.openProjectHint')
  return data
}
