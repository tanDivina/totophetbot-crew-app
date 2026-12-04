# Requirements: Tot op het Bot Interviews (Kiro Crew app)

## R1 Start an interview from chat
1. A person asks a Crew agent (dashboard chat or a connected channel) to start an interview; the `interviewer` agent lists bundled and user schemas and starts a session for the chosen one, in English or Spanish.
2. Each session has an id, a label, the schema id, a language and timestamps, and is saved in the data folder so it survives restarts and can be resumed from any channel.

## R2 Code checks every value
1. The agent never writes a value directly. It proposes values with a quote from the person's reply through `interview_record`.
2. The skeleton checks each proposal in order: path known, value valid for the schema, quote found in the reply, conflict with an earlier value, vague answer. Rejected proposals come back with a reason code the agent must act on (ask again, show the conflict, ask for a number).
3. Values from the person's own reply are confirmed only when the person states them; inferred or vague values stay `proposed` until the person confirms.
4. A conflict is never resolved silently: the agent shows both values and the person picks.

## R3 Planner drives the questions
1. `interview_next` returns at most 3 questions, in the schema's language, with kind (ask, confirm, resolve-conflict, fix-invalid) and hints, or says the interview is ready for approval.
2. The agent asks only what the planner returns.

## R4 Only the person approves
1. There is no approve tool for agents. The summary is approved on the app's dashboard page by the person, against the summary hash they are shown.
2. Export (JSON, Markdown) is refused when the session is not approved or changed after approval.
3. The agent can tell the person where to approve (the page route) and can export after approval.

## R5 Dashboard page
1. Lists sessions with schema, language, progress (confirmed, proposed, conflict, skipped, empty), step and last update.
2. Session detail: field table grouped by section with status and source quote, open conflicts highlighted, the summary with its hash, an Approve button (only in step approval), and export buttons after approval.
3. Readable in light and dark theme; no emoji, inline SVG icons only.

## R6 Safety
1. No answer text in logs. Data stays on the machine in the data folder.
2. The backend refuses requests that are not proxied by the gateway when `KIROCREW_PROXY_SECRET` is set.
3. Session ids are validated (`^[a-z0-9-]{8,64}$`) before any file access; schema ids only from the schema list.

## R7 Packaging
1. Installs with `kirocrew app install <path>` and enables cleanly; ships the interviewer agent, the run-interview skill, the MCP server, the backend and the page.
2. README explains features, install, a sample chat, and that the engine is the vendored Tot op het Bot skeleton (MIT, same author).

## R8 Real use (added December 4, after using the app on a pasted tour-operator voice note)
1. WHEN the person clearly corrects an earlier answer ("make that 6") THEN the system SHALL replace the value and SHALL NOT raise a conflict. A different value with no sign of a change SHALL still raise a conflict.
2. WHEN an earlier reply in the session already answers a field THEN the agent SHALL record it from that reply, with its exact quote checked in code, and SHALL NOT ask for it again.
3. Approximate wording ("about three hours") SHALL count as a stated answer. Only doubt or a range ("2 or 3 hours", "maybe") SHALL make a value vague.
4. WHEN a value is rejected for its format or its allowed values THEN the rejection SHALL name the format or list the allowed values, so the agent converts the answer instead of asking again.
5. Before saying it cannot help, the agent SHALL check the list of schemas.
6. The agent SHALL keep the language the interview started in.

