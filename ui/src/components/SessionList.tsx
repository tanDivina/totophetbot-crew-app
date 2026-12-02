import type { SessionStatus } from '../types'
import { absoluteTime, describeCounts, languageName, relativeTime, stepKind } from '../format'
import { ProgressBar, StepBadge } from './Badges'

interface Props {
  sessions: SessionStatus[]
  /** Schema id to its readable title, from /api/schemas. */
  schemaTitles: Record<string, string>
  selectedId: string | null
  onSelect: (id: string) => void
}

export function SessionList({ sessions, schemaTitles, selectedId, onSelect }: Props) {
  return (
    <ul className="tb-list" aria-label="Interviews">
      {sessions.map((session) => {
        const schemaTitle = schemaTitles[session.schemaId] ?? session.schemaId
        return (
          <li key={session.sessionId}>
            <button
              type="button"
              className="tb-session"
              aria-current={session.sessionId === selectedId}
              onClick={() => onSelect(session.sessionId)}
            >
              <span className="tb-session-head">
                <span className="tb-session-title">{session.label || schemaTitle}</span>
                <StepBadge step={stepKind(session.step)} />
              </span>
              <ProgressBar counts={session.counts} />
              <span className="tb-session-meta">
                <span>{describeCounts(session.counts)}</span>
              </span>
              <span className="tb-session-meta">
                {session.label ? <span>{schemaTitle}</span> : null}
                <span>{languageName(session.lang)}</span>
                <span title={absoluteTime(session.updatedAt)}>Updated {relativeTime(session.updatedAt)}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
