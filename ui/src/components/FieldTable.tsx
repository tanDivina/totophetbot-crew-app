import { useId, useMemo, useState } from 'react'
import type { FieldRow } from '../types'
import { conflictSide, formatValue } from '../format'
import { StatusBadge } from './Badges'

interface Group {
  section: string
  fields: FieldRow[]
}

/** Sections in the order they first appear, so the table follows the schema. */
function groupBySection(fields: FieldRow[]): Group[] {
  const groups = new Map<string, FieldRow[]>()
  for (const field of fields) {
    const section = field.section?.trim() || 'Other'
    const list = groups.get(section)
    if (list) list.push(field)
    else groups.set(section, [field])
  }
  return [...groups].map(([section, list]) => ({ section, fields: list }))
}

function needsAttention(field: FieldRow): boolean {
  return field.status === 'proposed' || field.status === 'conflict'
}

function Answer({ field }: { field: FieldRow }) {
  if (field.status === 'conflict') {
    const kept = formatValue(conflictSide(field.conflict?.kept).value)
    const incoming = formatValue(conflictSide(field.conflict?.incoming).value)
    return (
      <>
        <div>
          <span className="tb-muted">Kept: </span>
          {kept || 'No value'}
        </div>
        <div>
          <span className="tb-muted">New: </span>
          {incoming || 'No value'}
        </div>
      </>
    )
  }
  const text = formatValue(field.value)
  if (field.status === 'skipped') return <span className="tb-muted">Skipped on purpose</span>
  if (!text) return <span className="tb-muted">No answer yet</span>
  return (
    <>
      <div>{text}</div>
      {field.assumption ? <div className="tb-field-path">Assumed: {field.assumption}</div> : null}
      {field.invalid ? <div className="tb-field-path">This answer does not fit the rules of the form yet.</div> : null}
    </>
  )
}

export function FieldTable({ fields }: { fields: FieldRow[] }) {
  const [attentionOnly, setAttentionOnly] = useState(false)
  const checkboxId = useId()
  const attentionCount = useMemo(() => fields.filter(needsAttention).length, [fields])
  const groups = useMemo(
    () => groupBySection(attentionOnly ? fields.filter(needsAttention) : fields),
    [fields, attentionOnly],
  )

  if (fields.length === 0) return <p className="tb-note">No fields yet.</p>

  return (
    <div>
      <label className="tb-filter" htmlFor={checkboxId}>
        <input
          id={checkboxId}
          type="checkbox"
          checked={attentionOnly}
          onChange={(event) => setAttentionOnly(event.target.checked)}
        />
        <span>Only show fields that need attention ({attentionCount})</span>
      </label>
      {groups.length === 0 ? (
        <p className="tb-note">Nothing needs attention right now.</p>
      ) : (
        <div className="tb-table-wrap">
          <table className="tb-table">
            <caption className="tb-sr">Answers by field</caption>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Status</th>
                <th scope="col">Answer</th>
                <th scope="col">What you said</th>
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.section}>
                <tr>
                  <th scope="rowgroup" colSpan={4} className="tb-section">
                    {group.section}
                  </th>
                </tr>
                {group.fields.map((field) => (
                  <tr key={field.path} data-status={field.status}>
                    <td>
                      <div className="tb-field-title">{field.title || field.path}</div>
                      {field.title ? <div className="tb-field-path tb-mono">{field.path}</div> : null}
                    </td>
                    <td>
                      <StatusBadge status={field.status} />
                    </td>
                    <td>
                      <Answer field={field} />
                    </td>
                    <td>{field.quote ? <blockquote className="tb-quote">{`\u201C${field.quote}\u201D`}</blockquote> : null}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  )
}
