// Shapes returned by backend/server.mjs, which passes through lib/interview.mjs (design.md contracts).

export type FieldStatus = 'confirmed' | 'proposed' | 'conflict' | 'skipped' | 'empty'

export type Counts = Record<FieldStatus, number>

export interface SessionStatus {
  sessionId: string
  schemaId: string
  label?: string
  lang: string
  /** 'ask'/'interviewing' while collecting, then 'approval', then 'approved'. */
  step: string
  counts: Counts
  updatedAt: string
}

export interface ConflictSide {
  value?: unknown
  quote?: string
}

export interface FieldRow {
  path: string
  title?: string
  section?: string
  required?: boolean
  status: FieldStatus
  value?: unknown
  quote?: string
  /** What the interviewer assumed when it proposed an inferred value. */
  assumption?: string
  /** Set when the stored value fails the schema ('value') or a whole-record rule ('rule'). */
  invalid?: 'value' | 'rule'
  /** The two values in conflict. Each side is either the bare value or `{ value, quote }`. */
  conflict?: { kept?: unknown; incoming?: unknown }
}

export interface SummaryRow {
  path: string
  label: string
  status: 'confirmed' | 'skipped'
  value?: unknown
}

export interface SessionDetail extends SessionStatus {
  fields: FieldRow[]
  /** Present from the approval step on. */
  summary?: { rows: SummaryRow[]; hash: string }
  /** Present once approved. */
  approval?: { hash: string; at: string }
}

export interface SchemaInfo {
  id: string
  title: string
  languages?: string[]
  fieldCount?: number
  source?: 'bundled' | 'user'
}

export interface ExportResult {
  filename: string
  content: string
  format: 'json' | 'markdown'
}

/** What the page cares about in `step`. */
export type StepKind = 'collecting' | 'approval' | 'approved'
