import { Card, CardTitle } from '@kirocrew/app-sdk/ui'
import type { SessionDetail as Detail } from '../types'
import { absoluteTime, languageName, plural, relativeTime, stepKind, STATUS_ORDER, STATUS_LABEL } from '../format'
import type { ApiFailure } from '../api'
import { Icon } from '../icons'
import { ProgressBar, StepBadge } from './Badges'
import { ConflictList } from './ConflictList'
import { FieldTable } from './FieldTable'
import { SummaryPanel } from './SummaryPanel'

interface Props {
  detail: Detail
  schemaTitle: string
  approving: boolean
  exporting: 'json' | 'markdown' | null
  actionError: ApiFailure | null
  onBack: () => void
  onApprove: (hash: string) => void
  onExport: (format: 'json' | 'markdown') => void
  onDismissError: () => void
}

export function SessionDetail({
  detail,
  schemaTitle,
  approving,
  exporting,
  actionError,
  onBack,
  onApprove,
  onExport,
  onDismissError,
}: Props) {
  const step = stepKind(detail.step)
  const conflicts = detail.fields.filter((field) => field.status === 'conflict')
  const open = detail.counts.proposed + detail.counts.conflict

  return (
    <div className="tb-col">
      <button type="button" className="tb-btn tb-back" onClick={onBack}>
        <Icon name="back" />
        All interviews
      </button>

      <header className="tb-detail-head">
        <h2 className="tb-detail-title">
          <span>{detail.label || schemaTitle}</span>
          <StepBadge step={step} />
        </h2>
        <div className="tb-muted">
          {schemaTitle} · {languageName(detail.lang)} ·{' '}
          <span title={absoluteTime(detail.updatedAt)}>Updated {relativeTime(detail.updatedAt)}</span>
        </div>
      </header>

      <ProgressBar counts={detail.counts} />
      <div className="tb-counts">
        {STATUS_ORDER.map((key) => (
          <div className="tb-count" key={key} data-kind={key} data-zero={detail.counts[key] === 0}>
            <span className="tb-count-num">{detail.counts[key]}</span>
            <span>{STATUS_LABEL[key]}</span>
          </div>
        ))}
      </div>

      {actionError ? (
        <div className="tb-banner" data-kind="error" role="alert">
          <Icon name="alert" />
          <div className="tb-banner-body">
            <p>{actionError.message}</p>
            <div className="tb-banner-actions">
              <button type="button" className="tb-btn" onClick={onDismissError}>
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {step === 'collecting' ? (
        <div className="tb-banner" role="status">
          <Icon name="info" />
          <div className="tb-banner-body">
            <p>
              The interviewer is still collecting answers
              {open > 0 ? `, and ${plural(open, 'answer still needs', 'answers still need')} your attention` : ''}. Keep
              chatting. When everything is settled, the summary to approve appears here.
            </p>
          </div>
        </div>
      ) : null}

      {step === 'approval' ? (
        <div className="tb-banner" data-kind="action" role="status">
          <Icon name="shield" />
          <div className="tb-banner-body">
            <p>
              <strong>Your turn.</strong> Read the summary below. If it is right, approve it.
            </p>
          </div>
        </div>
      ) : null}

      <ConflictList fields={conflicts} />

      <SummaryPanel
        detail={detail}
        step={step}
        approving={approving}
        exporting={exporting}
        onApprove={onApprove}
        onExport={onExport}
      />

      <Card>
        <CardTitle>All fields</CardTitle>
        <FieldTable fields={detail.fields} />
      </Card>
    </div>
  )
}
