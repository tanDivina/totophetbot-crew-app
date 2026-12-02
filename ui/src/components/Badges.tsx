import type { Counts, FieldStatus, StepKind } from '../types'
import { STATUS_HELP, STATUS_LABEL, STATUS_ORDER, describeCounts, total } from '../format'
import { Icon, type IconName } from '../icons'

const STATUS_ICON: Record<FieldStatus, IconName> = {
  confirmed: 'check',
  proposed: 'clock',
  conflict: 'alert',
  skipped: 'minus',
  empty: 'circle',
}

/** Status as icon shape plus text, so the color is never the only signal. */
export function StatusBadge({ status }: { status: FieldStatus }) {
  return (
    <span className="tb-badge" data-kind={status} title={STATUS_HELP[status]}>
      <Icon name={STATUS_ICON[status]} size={13} />
      {STATUS_LABEL[status]}
    </span>
  )
}

export function StepBadge({ step }: { step: StepKind }) {
  if (step === 'approval') {
    return (
      <span className="tb-badge" data-kind="action">
        <Icon name="shield" size={13} />
        Needs your approval
      </span>
    )
  }
  if (step === 'approved') {
    return (
      <span className="tb-badge" data-kind="confirmed">
        <Icon name="check" size={13} />
        Approved
      </span>
    )
  }
  return (
    <span className="tb-badge" data-kind="neutral">
      <Icon name="clock" size={13} />
      In progress
    </span>
  )
}

/** Stacked bar of the five statuses. Empty fields are the unfilled part of the track. */
export function ProgressBar({ counts }: { counts: Counts }) {
  const sum = total(counts)
  const label = describeCounts(counts)
  return (
    <div className="tb-bar" role="img" aria-label={label} title={label}>
      {sum > 0 &&
        STATUS_ORDER.filter((key) => counts[key] > 0).map((key) => (
          <span key={key} data-kind={key} style={{ flexGrow: counts[key], flexBasis: 0 }} />
        ))}
    </div>
  )
}
