import type { AppApi } from '@kirocrew/app-sdk'
import type { ExportResult, SchemaInfo, SessionDetail, SessionStatus } from './types'

/** Declared in app.json under permissions.api. The gateway forwards it to backend/server.mjs. */
export const API_BASE = '/apps/totophetbot-interviews/api'

export const listSessions = (api: AppApi) =>
  api.get<{ sessions: SessionStatus[] }>(`${API_BASE}/sessions`).then((r) => r.sessions)

export const listSchemas = (api: AppApi) =>
  api.get<{ schemas: SchemaInfo[] }>(`${API_BASE}/schemas`).then((r) => r.schemas)

export const getDetail = (api: AppApi, id: string) => api.get<SessionDetail>(`${API_BASE}/sessions/${id}`)

export const approve = (api: AppApi, id: string, hash: string) =>
  api.post<SessionStatus>(`${API_BASE}/sessions/${id}/approve`, { hash })

export const exportSession = (api: AppApi, id: string, format: 'json' | 'markdown') =>
  api.get<ExportResult>(`${API_BASE}/sessions/${id}/export?format=${format}`)

/** A failed call as the page shows it. */
export interface ApiFailure {
  /** The backend's error code, or 'network' / 'permission' / 'http-<status>'. */
  code: string
  message: string
}

const MESSAGES: Record<string, string> = {
  unauthorized: 'The app did not accept this request. Reload the page and try again.',
  'unknown-session': 'That interview no longer exists.',
  'unknown-schema': 'That interview type is not available.',
  'bad-input': 'The app could not read that request.',
  'not-ready': 'This interview is not ready for approval yet. Keep answering in chat.',
  'hash-mismatch': 'The answers changed while you were reviewing. Check the updated summary and approve again.',
  'not-approved': 'Approve the summary first, then export it.',
  'changed-since-approval': 'The answers changed after approval. Approve the new summary to export it.',
  'too-large': 'That request was too large.',
  internal: 'Something went wrong inside the app. Try again in a moment.',
  network: 'The app did not answer. It may be restarting, so try again in a moment.',
  permission: 'This page is not allowed to reach the app. Check the app permissions.',
  app_not_enabled: 'The app is turned off. Enable it from the app library and reload.',
}

const CODE_RE = /^[a-z][a-z0-9_-]{0,40}$/

/** Turn a thrown AppApiError (or anything else) into a code and a sentence for the person. Never shows raw bodies. */
export function toFailure(err: unknown): ApiFailure {
  const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 0
  const body = typeof (err as { body?: unknown })?.body === 'string' ? (err as { body: string }).body : ''
  let code = ''
  if (body) {
    try {
      const parsed = JSON.parse(body) as { error?: unknown; code?: unknown }
      // The app answers { error: "<code>" }; the gateway answers { code, error: "<sentence>" }.
      if (typeof parsed.error === 'string' && CODE_RE.test(parsed.error)) code = parsed.error
      else if (typeof parsed.code === 'string' && CODE_RE.test(parsed.code)) code = parsed.code
    } catch {
      /* not JSON: fall through to the status */
    }
  }
  if (!code) {
    if (status === 403) code = 'permission'
    else if (status > 0) code = `http-${status}`
    else code = 'network'
  }
  return { code, message: MESSAGES[code] ?? `Something went wrong (${code}).` }
}
