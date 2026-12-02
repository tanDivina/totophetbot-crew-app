# Design

## Overview
Crew agent (model via the person's Kiro sign-in) <-> MCP server `mcp/server.mjs` (stdio) -> `lib/interview.mjs` -> `vendor/totophetbot-skeleton.mjs`, sessions in `lib/store.mjs`.
Dashboard page `ui/` -> gateway proxy `/apps/totophetbot-interviews/api/*` -> `backend/server.mjs` -> the same `lib/interview.mjs`.

## Data folder
`process.env.TOTOPHETBOT_DATA` or `~/.kiro/crew/apps/totophetbot-interviews/data`. Layout:
- `sessions/<id>.json`: `{ id, schemaId, label, lang, createdAt, updatedAt, session }` where `session` is the skeleton `serialize(session)` string.
- `schemas/*.json`: user schemas (optional). Bundled schemas are in the app's `schemas/` folder; a user schema with the same id wins.

## lib/store.mjs (contract)
- `dataDir()`; `listSessionFiles()` -> metadata array sorted by `updatedAt` desc; `readSession(id)` -> record or null; `writeSession(record)` atomic (temp file + rename); `isValidId(id)`; `newId()` (crypto random, 12 hex chars after a `s-` prefix).

## lib/interview.mjs (contract, all functions async, all return plain JSON)
Errors are thrown as `InterviewError` with `code` (`unknown-schema`, `unknown-session`, `bad-input`, `not-ready`, `hash-mismatch`, `not-approved`, `changed-since-approval`) and a short message without answer text.
- `listSchemas()` -> `[{ id, title, languages, fieldCount, source: "bundled"|"user" }]`
- `startInterview({ schemaId, lang = "en", label })` -> `{ sessionId, plan }`
- `getPlan(sessionId)` -> `plan`: `{ step: "ask", questions: [{ path, kind, text, hint?, proposed?, conflict? }] }` or `{ step: "approval", reviewRoute: "/apps/totophetbot-interviews?session=<id>" }`; question text picked from `x-interview` for `lang`, falling back to English.
- `recordReply(sessionId, { reply, proposals: [{ path, value, quote, inferred?: boolean, vague?: boolean }] })` -> `{ accepted: [{ path, status }], rejected: [{ path, reason, detail }], conflicts: [{ path, kept, incoming }], plan }`. Uses `beginTurn` for the asked paths of the current plan, `recordReply`, `checkProposal` per proposal, then `answer` (confirmed, quote from the reply and not inferred or vague) or `propose` (otherwise); conflicts become conflict state. Then `checkRecord`.
- `confirmField(sessionId, path)`, `skipField(sessionId, path)`, `resolveConflict(sessionId, path, "kept"|"incoming")`, `addItem(sessionId, arrayPath)` -> `{ plan }`
- `getStatus(sessionId)` -> `{ sessionId, schemaId, label, lang, step, counts: { confirmed, proposed, conflict, skipped, empty }, updatedAt }`
- `getDetail(sessionId)` -> status plus `fields: [{ path, title, section, status, value?, quote?, conflict? }]` and, when step is approval or approved, `summary: { rows, hash }`
- `approve(sessionId, hash)` -> status. Only the backend calls this. Throws `not-ready` unless step is approval, `hash-mismatch` if the hash differs from the current summary hash.
- `exportSession(sessionId, format: "json"|"markdown")` -> `{ filename, content }` using `requireApproved` then `toJson` / `toMarkdown`.
- `listSessions()` -> status array.
Every mutating call: read, apply skeleton transitions, write, return. Paths are skeleton `FieldPath` strings as the skeleton uses them.

## MCP tools (mcp/server.mjs), names prefixed `interview_`
`interview_list_schemas`, `interview_start`, `interview_next`, `interview_record`, `interview_confirm`, `interview_skip`, `interview_resolve_conflict`, `interview_add_item`, `interview_status`, `interview_export`, `interview_list_sessions`. No approve tool. Each tool's description tells the agent the rules (ask only planner questions, never invent values, quote the person, act on rejection reasons, approval happens on the page). `inputSchema` flat and strict (`additionalProperties: false`). Results as one `text` content item with JSON; errors as `isError: true` with the code. Protocol version: echo the client's `protocolVersion` if it is one of `2025-06-18`, `2025-03-26`, `2024-11-05`, else `2025-06-18`. Logs only to stderr, never answer text.

## Backend (backend/server.mjs)
`node:http` on `127.0.0.1:$PORT`. Routes (the gateway forwards `/apps/totophetbot-interviews/api/*`; accept both the full and the stripped prefix): `GET /health`, `GET api/sessions`, `GET api/sessions/:id`, `POST api/sessions/:id/approve {hash}`, `GET api/sessions/:id/export?format=json|markdown`, `GET api/schemas`. Proxy check: when `KIROCREW_PROXY_SECRET` is set, require the header the gateway sets (read `kiro_crew/apps/proxy_auth.py` in the installed kirocrew package under ~/.local/pipx/venvs/kirocrew/lib/python3.12/site-packages/ and mirror its check in JS). JSON errors `{ error: code }`.

## UI (ui/src/App.tsx)
`useAppApi()` for calls, components from `@kirocrew/app-sdk/ui`. Session list, detail view (by `?session=` or click), Approve with the shown hash, export downloads. Polls every 5 s while open.

## Agent and skill
`agents/interviewer.json`: `{ name: "interviewer", model: "auto", description, prompt, tools: ["@totophetbot"] }` (the MCP server key). `skills/run-interview/SKILL.md` with frontmatter, the loop: list schemas, start, next, ask, record with quotes, handle rejections and conflicts, repeat, send the person to the page to approve, export.

## Manifest
`mcpServers: { "totophetbot": { "command": "node", "args": ["{APP_ROOT}/mcp/server.mjs"] } }` (check that `{APP_ROOT}` is resolved for mcpServers in kiro_crew/apps; if not, use the form the installed built-in apps use), `backend: { entryPoint: "backend/server.mjs", type: "node", healthCheck: "/health" }`, `ui.pages` route `/apps/totophetbot-interviews`, `permissions.api: ["/apps/totophetbot-interviews/api", "/apps/totophetbot-interviews/api/*"]`, `minKiroCrewVersion: "0.14.0"`, license MIT, tags, useCases, highlights.
