import type { Counts, FieldStatus, StepKind } from './types'

/** R6.3, same pattern the backend enforces. */
const SESSION_ID_RE = /^[a-z0-9-]{8,64}$/

export function isSessionId(value: string | null | undefined): value is string {
  return typeof value === 'string' && SESSION_ID_RE.test(value)
}

export const STATUS_ORDER: FieldStatus[] = ['confirmed', 'proposed', 'conflict', 'skipped', 'empty']

export const STATUS_LABEL: Record<FieldStatus, string> = {
  confirmed: 'Confirmed',
  proposed: 'Proposed',
  conflict: 'Conflict',
  skipped: 'Skipped',
  empty: 'Empty',
}

export const STATUS_HELP: Record<FieldStatus, string> = {
  confirmed: 'You stated this yourself.',
  proposed: 'The interviewer has a value but you have not confirmed it yet.',
  conflict: 'Two different answers were given. Say in chat which one is right.',
  skipped: 'You chose not to answer this.',
  empty: 'Not answered yet.',
}

export function stepKind(step: string): StepKind {
  if (step === 'approval') return 'approval'
  if (step === 'approved') return 'approved'
  return 'collecting'
}

export function total(counts: Counts): number {
  return STATUS_ORDER.reduce((sum, key) => sum + (counts[key] ?? 0), 0)
}

/** A value as one line of text for a table cell. */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  let text: string
  if (typeof value === 'string') text = value
  else if (typeof value === 'boolean') text = value ? 'Yes' : 'No'
  else if (typeof value === 'number' || typeof value === 'bigint') text = String(value)
  else if (Array.isArray(value) && value.every((item) => item === null || typeof item !== 'object')) {
    text = value.map((item) => formatValue(item)).join(', ')
  } else text = JSON.stringify(value)
  return text.length > 2000 ? `${text.slice(0, 2000)}...` : text
}

/** A conflict side is either the bare value or `{ value, source: { quote } }`. */
export function conflictSide(side: unknown): { value: unknown; quote?: string } {
  if (side !== null && typeof side === 'object' && !Array.isArray(side) && 'value' in side) {
    const record = side as { value: unknown; quote?: unknown; source?: { quote?: unknown } }
    const quote = typeof record.quote === 'string' ? record.quote : typeof record.source?.quote === 'string' ? record.source.quote : undefined
    return { value: record.value, quote }
  }
  return { value: side }
}

/**
 * Locale for every Intl call on the page. All page copy is English, so dates, relative times and language
 * names are English too, whatever the browser language is. If a locale choice is ever added, it has to
 * switch the copy as well, not only this constant.
 */
export const UI_LOCALE = 'en'

export function absoluteTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.round((date.getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  const rtf = new Intl.RelativeTimeFormat(UI_LOCALE, { numeric: 'auto' })
  if (abs < 45) return rtf.format(0, 'second')
  if (abs < 45 * 60) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 22 * 3600) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 6 * 86400) return rtf.format(Math.round(seconds / 86400), 'day')
  return absoluteTime(iso)
}

/** Names for the languages the bundled schemas use, so the common case never depends on Intl.DisplayNames. */
const LANGUAGE_NAMES: Record<string, string> = { en: 'English', es: 'Spanish' }

/** An English name for a language code such as 'en' or 'es'. Unknown or malformed codes come back upper-cased. */
export function languageName(code: string): string {
  const trimmed = code.trim()
  const known = LANGUAGE_NAMES[trimmed.toLowerCase()]
  if (known) return known
  try {
    return new Intl.DisplayNames(UI_LOCALE, { type: 'language' }).of(trimmed) ?? trimmed.toUpperCase()
  } catch {
    return trimmed.toUpperCase()
  }
}

/** The hash in groups of eight characters, easy to compare by eye. */
export function groupHash(hash: string): string {
  return hash.replace(/(.{8})/g, '$1 ').trim()
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** One sentence that says what the progress bar shows, for screen readers and tooltips. */
export function describeCounts(counts: Counts): string {
  const parts = STATUS_ORDER.filter((key) => (counts[key] ?? 0) > 0).map((key) => `${counts[key]} ${STATUS_LABEL[key].toLowerCase()}`)
  return parts.length > 0 ? parts.join(', ') : 'No fields'
}

/** A file name safe to hand to the browser, whatever the backend sent. */
export function safeFilename(name: string, fallback: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '')
  return cleaned.length > 0 ? cleaned.slice(0, 120) : fallback
}

/** Save text as a file through the browser. */
export function downloadText(filename: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
