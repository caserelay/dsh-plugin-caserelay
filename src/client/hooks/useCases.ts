import { useState, useEffect } from 'react'
import type { CaseItem, CaseStore } from '@/types/cases'
import type { Project } from '@/types/project'

export function useCases(store: CaseStore, project: Project) {
  const [folders, setFolders] = useState<string[]>([])
  const [items, setItems] = useState<CaseItem[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [revision, refresh] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let stale = false
    setLoading(true)
    store
      .load()
      .then(
        (data) => {
          if (!stale) {
            setFolders(data.folders)
            setItems(data.items)
            setErrors(data.errors)
          }
        },
        (e) => {
          if (!stale) {
            setFolders([])
            setItems([])
            setErrors([e.message])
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
  function saved(msg?: string) {
    setMessage(msg || '')
    if (msg) refresh((n) => n + 1)
  }
  return { folders, items, errors, loading, message, saved }
}
