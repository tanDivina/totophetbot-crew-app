import { Card, CardTitle } from '@kirocrew/app-sdk/ui'
import type { SessionDetail, StepKind } from '../types'
import { absoluteTime, formatValue, groupHash } from '../format'
import { Icon } from '../icons'

interface Props {
  detail: SessionDetail
  step: StepKind
  approving: boolean
  exporting: 'json' | 'markdown' | null
  onApprove: (hash: string) => void
  onExport: (format: 'json' | 'markdown') => void
}

/** The summary the person approves, its fingerprint (hash), the Approve button, and exports once approved. */
export function SummaryPanel({ detail, step, approving, exporting, onApprove, onExport }: Props) {
  const summary = detail.summary
  if (step === 'collecting' || !summary) return null
  const approved = step === 'approved'

  return (
    <Card>
      <CardTitle>{approved ? 'Approved summary' : 'Summary to approve'}</CardTitle>
      {!approved ? (
        <p className="tb-note" style={{ marginBottom: 8 }}>
          Check every line. This is exactly what will be saved once you approve.
        </p>
      ) : null}

      {summary.rows.length === 0 ? (
        <p className="tb-note">The summary has no rows.</p>
      ) : (
        <ul className="tb-summary">
          {summary.rows.map((row) => (
            <li key={row.path}>
              <span className="tb-summary-label">{row.label}</span>
              <span className="tb-summary-value">
                {row.status === 'skipped' ? <span className="tb-muted">Skipped on purpose</span> : formatValue(row.value)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="tb-hash">
        <span className="tb-muted">Fingerprint of these answers (SHA-256)</span>
        <code className="tb-mono">{groupHash(summary.hash)}</code>
        <span className="tb-muted">If any answer changes, the fingerprint changes and you approve again.</span>
      </div>

      {approved ? (
        <>
          <div className="tb-banner" data-kind="success" style={{ marginTop: 14 }} role="status">
            <Icon name="check" />
            <div className="tb-banner-body">
              <p>
                <strong>Approved</strong>
                {detail.approval?.at ? ` on ${absoluteTime(detail.approval.at)}` : ''}. You can download the approved
                answers.
              </p>
            </div>
          </div>
          <div className="tb-export-row">
            <button type="button" className="tb-btn" disabled={exporting !== null} onClick={() => onExport('json')}>
              <Icon name="download" />
              {exporting === 'json' ? 'Preparing...' : 'Download JSON'}
            </button>
            <button type="button" className="tb-btn" disabled={exporting !== null} onClick={() => onExport('markdown')}>
              <Icon name="download" />
              {exporting === 'markdown' ? 'Preparing...' : 'Download Markdown'}
            </button>
          </div>
        </>
      ) : (
        <div className="tb-approve-row">
          <button
            type="button"
            className="tb-btn tb-btn-primary tb-btn-large"
            disabled={approving}
            onClick={() => onApprove(summary.hash)}
          >
            <Icon name="shield" size={18} />
            {approving ? 'Approving...' : 'Approve this summary'}
          </button>
          <span className="tb-muted">Only you can approve. The interviewer cannot.</span>
        </div>
      )}
    </Card>
  )
}
