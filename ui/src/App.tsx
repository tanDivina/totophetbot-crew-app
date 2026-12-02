import { useMemo } from 'react'
import { useTheme } from '@kirocrew/app-sdk'
import { PageHeader } from '@kirocrew/app-sdk/ui'
import { languageName } from './format'
import { Icon } from './icons'
import { SessionDetail } from './components/SessionDetail'
import { SessionList } from './components/SessionList'
import { STYLES } from './styles'
import { useInterviews } from './useInterviews'

export default function TotophetbotInterviews() {
  const theme = useTheme()
  const state = useInterviews()

  const schemaTitles = useMemo(
    () => Object.fromEntries(state.schemas.map((schema) => [schema.id, schema.title])),
    [state.schemas],
  )
  const hasSelection = state.selectedId !== null

  return (
    <>
      <PageHeader
        title="Interviews"
        subtitle="Review what the interviewer collected in chat, and approve it when it is right."
      />
      <div className="px-6 pb-8 overflow-y-auto flex-1 min-h-0">
        <style>{STYLES}</style>
        <div className="tb-root" data-mode={theme.mode === 'dark' ? 'dark' : 'light'}>
          {state.listError ? (
            <div className="tb-banner" data-kind="error" role="alert" style={{ marginBottom: 14 }}>
              <Icon name="alert" />
              <div className="tb-banner-body">
                <p>{state.listError.message}</p>
                <div className="tb-banner-actions">
                  <button type="button" className="tb-btn" onClick={() => void state.refresh()}>
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="tb-layout" data-selected={hasSelection}>
            <div className="tb-col tb-list-col">
              <div className="tb-toolbar">
                <h2 className="tb-section-title" style={{ margin: 0 }}>
                  Your interviews
                </h2>
                <button type="button" className="tb-btn" disabled={state.refreshing} onClick={() => void state.refresh()}>
                  <Icon name="refresh" />
                  {state.refreshing ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>

              {state.sessions === null ? (
                <p className="tb-note" role="status">
                  Loading interviews...
                </p>
              ) : state.sessions.length === 0 ? (
                <div className="tb-empty">
                  <h3>No interviews yet</h3>
                  <p>
                    Interviews start in chat. Ask the interviewer agent to run one, and it will show up here for you to
                    review and approve.
                  </p>
                  {state.schemas.length > 0 ? (
                    <ul aria-label="Interviews you can start">
                      {state.schemas.map((schema) => (
                        <li key={schema.id}>
                          <strong>{schema.title}</strong>
                          {schema.languages && schema.languages.length > 0 ? (
                            <span className="tb-muted"> ({schema.languages.map(languageName).join(', ')})</span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <SessionList
                  sessions={state.sessions}
                  schemaTitles={schemaTitles}
                  selectedId={state.selectedId}
                  onSelect={state.select}
                />
              )}
            </div>

            <div className="tb-col tb-detail-col">
              {state.detail ? (
                <SessionDetail
                  detail={state.detail}
                  schemaTitle={schemaTitles[state.detail.schemaId] ?? state.detail.schemaId}
                  approving={state.approving}
                  exporting={state.exporting}
                  actionError={state.actionError}
                  onBack={() => state.select(null)}
                  onApprove={(hash) => void state.approve(hash)}
                  onExport={(format) => void state.exportAs(format)}
                  onDismissError={state.dismissActionError}
                />
              ) : hasSelection && state.detailError ? (
                <div className="tb-banner" data-kind="error" role="alert">
                  <Icon name="alert" />
                  <div className="tb-banner-body">
                    <p>{state.detailError.message}</p>
                    <div className="tb-banner-actions">
                      <button type="button" className="tb-btn" onClick={() => state.select(null)}>
                        Back to the list
                      </button>
                      <button type="button" className="tb-btn" onClick={() => void state.refresh()}>
                        Try again
                      </button>
                    </div>
                  </div>
                </div>
              ) : hasSelection ? (
                <p className="tb-note" role="status">
                  Loading interview...
                </p>
              ) : (
                <div className="tb-empty">
                  <h3>Pick an interview</h3>
                  <p>Choose one on the left to see its answers, what you said, and the summary to approve.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
