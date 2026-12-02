import type { FieldRow } from '../types'
import { conflictSide, formatValue } from '../format'
import { Icon } from '../icons'

function Version({ label, side }: { label: string; side: unknown }) {
  const { value, quote } = conflictSide(side)
  return (
    <div className="tb-version">
      <div className="tb-version-label">{label}</div>
      <div className="tb-version-value">{formatValue(value) || 'No value'}</div>
      {quote ? <div className="tb-version-quote">{`\u201C${quote}\u201D`}</div> : null}
    </div>
  )
}

/** Open conflicts, loud on purpose. The person settles them in chat; the agent never picks. */
export function ConflictList({ fields }: { fields: FieldRow[] }) {
  if (fields.length === 0) return null
  return (
    <section className="tb-conflicts" aria-label="Open conflicts">
      <div className="tb-banner" data-kind="error" role="status">
        <Icon name="alert" />
        <div className="tb-banner-body">
          <p>
            <strong>{fields.length === 1 ? 'One answer conflicts' : `${fields.length} answers conflict`}.</strong> Tell the
            interviewer in chat which one is right. It will not choose for you.
          </p>
        </div>
      </div>
      {fields.map((field) => (
        <div className="tb-conflict" key={field.path}>
          <h4>{field.title || field.path}</h4>
          <div className="tb-versions">
            <Version label="Earlier answer (kept)" side={field.conflict?.kept} />
            <Version label="New answer" side={field.conflict?.incoming} />
          </div>
        </div>
      ))}
    </section>
  )
}
