import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppApi, useAppInfo, useNotify } from '@kirocrew/app-sdk'
import * as backend from './api'
import type { ApiFailure } from './api'
import { downloadText, isSessionId, safeFilename } from './format'
import type { SchemaInfo, SessionDetail, SessionStatus } from './types'

/** The page refreshes this often while it is open and visible. */
export const POLL_MS = 5000

/** The session named by ?session=<id> in the page address, if it is a valid id. */
function sessionFromAddress(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('session')
    return isSessionId(id) ? id : null
  } catch {
    return null
  }
}

export function useInterviews() {
  const api = useAppApi()
  const info = useAppInfo()
  const notify = useNotify()

  const [sessions, setSessions] = useState<SessionStatus[] | null>(null)
  const [schemas, setSchemas] = useState<SchemaInfo[]>([])
  const [listError, setListError] = useState<ApiFailure | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(sessionFromAddress)
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [detailError, setDetailError] = useState<ApiFailure | null>(null)
  const [actionError, setActionError] = useState<ApiFailure | null>(null)
  const [approving, setApproving] = useState(false)
  const [exporting, setExporting] = useState<'json' | 'markdown' | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // Latest values for callbacks that must not change identity on every render.
  const apiRef = useRef(api)
  apiRef.current = api
  const notifyRef = useRef(notify)
  notifyRef.current = notify
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  const active = info.active !== false
  const activeRef = useRef(active)
  activeRef.current = active

  /** Newest request wins: a slow answer for an old selection is dropped. */
  const requestSeq = useRef(0)
  const inFlight = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async (mode: 'poll' | 'now' = 'now') => {
    if (mode === 'poll' && (inFlight.current > 0 || document.hidden || !activeRef.current)) return
    const seq = ++requestSeq.current
    const wanted = selectedRef.current
    inFlight.current += 1
    if (mode === 'now') setRefreshing(true)
    try {
      const [listResult, detailResult] = await Promise.allSettled([
        backend.listSessions(apiRef.current),
        wanted ? backend.getDetail(apiRef.current, wanted) : Promise.resolve(null),
      ])
      if (!mounted.current || seq !== requestSeq.current) return
      if (listResult.status === 'fulfilled') {
        setSessions(listResult.value)
        setListError(null)
      } else {
        setListError(backend.toFailure(listResult.reason))
      }
      if (detailResult.status === 'fulfilled') {
        setDetail(detailResult.value)
        setDetailError(null)
      } else {
        const failure = backend.toFailure(detailResult.reason)
        setDetailError(failure)
        if (failure.code === 'unknown-session') setDetail(null)
      }
    } finally {
      inFlight.current -= 1
      if (mounted.current && mode === 'now') setRefreshing(false)
    }
  }, [])

  // Schemas change rarely, so one read is enough. They give sessions a readable title.
  useEffect(() => {
    let cancelled = false
    backend
      .listSchemas(apiRef.current)
      .then((list) => {
        if (!cancelled) setSchemas(list)
      })
      .catch(() => {
        /* titles fall back to the schema id */
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Read at once when the selection changes, then poll while the page is open.
  useEffect(() => {
    void load('now')
  }, [load, selectedId])

  useEffect(() => {
    const timer = window.setInterval(() => void load('poll'), POLL_MS)
    const onVisible = () => {
      if (!document.hidden) void load('poll')
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [load])

  // A page that became visible again catches up at once.
  useEffect(() => {
    if (active) void load('poll')
  }, [active, load])

  const select = useCallback((id: string | null) => {
    setSelectedId(id)
    setDetail(null)
    setDetailError(null)
    setActionError(null)
  }, [])

  const approve = useCallback(
    async (hash: string) => {
      const id = selectedRef.current
      if (!id) return
      setApproving(true)
      setActionError(null)
      try {
        await backend.approve(apiRef.current, id, hash)
        notifyRef.current('Summary approved.', { type: 'success' })
      } catch (err) {
        setActionError(backend.toFailure(err))
      } finally {
        if (mounted.current) setApproving(false)
      }
      // Show what the backend now says, also after a refusal (the answers may have changed).
      await load('now')
    },
    [load],
  )

  const exportAs = useCallback(async (format: 'json' | 'markdown') => {
    const id = selectedRef.current
    if (!id) return
    setExporting(format)
    setActionError(null)
    try {
      const result = await backend.exportSession(apiRef.current, id, format)
      const extension = format === 'json' ? 'json' : 'md'
      downloadText(
        safeFilename(result.filename, `interview.${extension}`),
        result.content,
        format === 'json' ? 'application/json' : 'text/markdown',
      )
    } catch (err) {
      setActionError(backend.toFailure(err))
    } finally {
      if (mounted.current) setExporting(null)
    }
  }, [])

  return {
    sessions,
    schemas,
    listError,
    selectedId,
    detail: detail && detail.sessionId === selectedId ? detail : null,
    detailError,
    actionError,
    approving,
    exporting,
    refreshing,
    select,
    refresh: () => load('now'),
    approve,
    exportAs,
    dismissActionError: () => setActionError(null),
  }
}
