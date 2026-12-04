# Tot op het Bot Interviews: features

Submission for Best Kiro Crew App. This page says what the app does, how each part works, and where to find it in the code.

## The problem

Most people would rather answer a few questions in chat than fill in a long form. A tour operator can tell you about their business in a conversation. The same person gives up on a twelve-section web form.

Chat has its own problem. A model that fills in a record from a conversation can invent a value, mishear a number, or quietly settle a contradiction. The record then looks complete but nobody can say which parts were really said. Most chat-to-record flows have no check between the person's words and what gets saved.

## What the app does

You tell a Crew agent you want to be interviewed. It asks a few questions at a time. You answer in your own words. Every value the agent wants to save goes through code that checks it. At the end, you read the summary on a dashboard page and approve it yourself. Only then can the record be exported.

## What it adds to Kiro Crew

| Piece | File | What it is |
|---|---|---|
| Agent | `agents/interviewer.json` | The `interviewer` agent. Tested in the Crew dashboard chat; as a Crew agent it can also run in other channels your Crew is connected to (not tested yet). |
| MCP server | `mcp/server.mjs` | Its own stdio MCP server with 11 `interview_*` tools. Plain Node, no dependencies. |
| Dashboard page | `ui/`, route `/apps/totophetbot-interviews` | The **Interviews** page in the sidebar. Lists sessions, shows answers, conflicts and the summary, and holds the Approve button. |
| Skill | `skills/run-interview/SKILL.md` | The step-by-step way to run an interview with the tools. |
| Backend | `backend/server.mjs` | Small HTTP server for the page. |

The agent declares the MCP server inline in its own file, and `includeMcpJson` is false. The agent's `allowedTools` list names the 11 interview tools and nothing else.

The tools are `interview_list_schemas`, `interview_start`, `interview_next`, `interview_record`, `interview_confirm`, `interview_skip`, `interview_resolve_conflict`, `interview_add_item`, `interview_status`, `interview_export` and `interview_list_sessions`.

## How values are checked in code

The agent cannot write a value. It calls `interview_record` with the person's reply, copied word for word, and a list of proposals. Each proposal has a path, a value and a quote. The code in `lib/interview.mjs`, on top of the Tot op het Bot skeleton, checks each proposal in this order:

1. The path must exist in the schema.
2. The value must be valid for that field (type, length, pattern, and so on).
3. The quote must appear in the person's reply. The match ignores case and extra spaces.
4. The value must not contradict an earlier confirmed answer.
5. If the agent marked it as inferred or vague, it is stored as proposed, not confirmed.

A rejection comes back with a reason code and a short detail. The agent has to act on it. These are the real reasons:

| Reason | Meaning |
|---|---|
| `unknown-path` | The path is not a field of this schema. Also returned when the field does not exist yet, for example a tour nobody has added. |
| `invalid-value` | The value breaks the field's rules. The detail lists the failed rule keywords, never the value. |
| `quote-not-found` | The quote is not in the reply. The agent must copy the person's exact words or ask again. |
| `in-conflict` | The field already has an open conflict, so the value was not stored. The rejection carries `kept` and `incoming` with their quotes, and its detail names the next call: `interview_resolve_conflict` with this `path` and `kept` or `incoming`. |

Two more outcomes are not rejections:

- **Conflict.** A different value for an already confirmed field becomes a conflict. It comes back in `conflicts` with both quotes.
- **Earlier replies.** A quote may come from any earlier reply of the same session, not only the latest one, so a pasted voice note answers later questions without asking again. The stored source points to that reply's turn and the accepted entry has `fromEarlierReply: true`. Agent messages and labels are never searched.
- **Correction.** A proposal marked `correction: true` replaces the earlier value instead. The agent sets it only when the reply explicitly changes the person's own answer, such as "make that 5, my sister is joining". The accepted entry has `corrected: true` and `replaced`, the old value with its quote. All checks above still apply. On an empty field a correction is a normal answer, and on a field already in conflict it is rejected with `in-conflict`.
- **Proposed.** An inferred or vague value is stored as proposed. It comes back as a confirm question, and `interview_confirm` is called only after the person says yes to that one value.

Other failures return an error code: `bad-input`, `unknown-schema`, `unknown-session`, `not-ready`, `hash-mismatch`, `not-approved` and `changed-since-approval`. Error messages name paths and rules, not answer text.

The planner also limits the agent. `interview_next` returns at most three questions, in the interview language, with English as the fallback. The agent is told to ask only those.

## Human-only approval

There is no approve tool. It is not in the MCP server and not in the agent's allowed tools.

The person approves on the Interviews page. The page shows the summary and its SHA-256 fingerprint. When the person clicks **Approve this summary**, the page sends that hash to the backend. `approve` in `lib/interview.mjs` then does three checks:

- The session must be at the approval step, or it fails with `not-ready`.
- The summary must be buildable, so no field can still be open.
- The hash must equal the hash of the current summary, or it fails with `hash-mismatch`.

If any answer changes after approval, the hash changes and the approval no longer counts. `interview_export` and the page's download buttons refuse with `not-approved` before approval and `changed-since-approval` after a change. Export is JSON or Markdown.

## Conflicts are never settled by the agent

When the person gives a second, different value for a field with no sign that they meant to change it, the code does not overwrite the first. It records a conflict and keeps both values with their quotes. The agent shows both in plain words, says which came first, and asks. Only then does it call `interview_resolve_conflict` with `kept` or `incoming`.

While a conflict is open, a new proposal for that field is not stored. `interview_record` rejects it with `in-conflict`. The rejection holds both values with their quotes, and its detail names the next call: `interview_resolve_conflict` with the field's path and `kept` or `incoming`.

The agent also settles the conflict first. When the plan holds a `resolve-conflict` question and the person's reply picks one of the two values, the agent calls `interview_resolve_conflict` before `interview_record`, then records the rest of that reply without a proposal for the conflicted path. If the reply does not clearly pick one, the agent asks. This order is set in the agent prompt and in `skills/run-interview/SKILL.md`. The code does not enforce it, because the choice is the person's and the code cannot read it from a reply.

A clear correction is different. If a guest said "4 adults" and later says "make that 5, my sister is joining", asking "4 or 5?" would be annoying. The agent marks that proposal `correction: true` and quotes the correcting words. The code then raises the conflict and settles it at once with the new value, so the field is confirmed with the new value and quote. The result reports `corrected: true` and the replaced value. The model only proposes the correction. The code still checks the quote and the value, and the person still approves the summary. The session does not keep the replaced value after that call. The reply that held the old value stays in the session's turns.

The dashboard page shows open conflicts side by side, as "Earlier answer (kept)" and "New answer", each with the person's quote. The page does not resolve conflicts. It tells the person to answer in chat.

## Sessions you can resume

Every session is one JSON file in `sessions/` in the data folder. Writes are atomic: the app writes a temp file, syncs it, and renames it over the old file. The data folder is `TOTOPHETBOT_DATA`, or `~/.kiro/crew/apps/totophetbot-interviews/data` by default.

`interview_list_sessions` and `interview_status` let the agent find a session and say how far along it is. A person can stop and pick the session up again later. The page shows progress as counts of confirmed, proposed, conflict, skipped and empty fields, and refreshes every 5 seconds while it is open.

## Schemas

Bundled:

| Id | Title | Language |
|---|---|---|
| `tour-onboarding` | Tour listing | English and Spanish |
| `devpost-writer` | Devpost submission | English |
| `finca-report` | Informe de campo / Field report | Spanish, with English question text as well |

To add your own, put a JSON Schema file in `schemas/` in the data folder. The file name without `.json` is the schema id: lowercase letters, digits, `-` and `_`, up to 64 characters. Each field carries an `x-interview` block with a question, optional examples per language, and an order. A user schema with the same id as a bundled one replaces it. It appears the next time the agent lists schemas. Files that are not valid schemas are left out of the list.

Arrays are supported. After the person says they have another tour, `interview_add_item` adds a new item with its own questions.

## Privacy and safety

- **Local data.** Sessions are plain JSON files on the machine that runs Crew. The session folder is created with mode 0700 and each file with mode 0600. The interview tools make no network calls.
- **No answer text in logs.** The MCP server logs only an error class name to stderr. The backend logs only event names and error codes. Error messages are written without values.
- **Loopback only.** The backend listens on `127.0.0.1`.
- **Gateway requests only, when the secret is set.** If `KIROCREW_PROXY_SECRET` is set, every request except `/health` needs a valid `X-KiroCrew-Proxy` header. The header is a timestamp and an HMAC-SHA256 signature over the method, target and body hash. Missing, malformed, stale (over 60 seconds) or wrong signatures get a 401. If the secret is not set, the backend still runs, prints a warning on startup, and skips the signature check. It stays loopback only.
- **Input limits.** Session ids must match `^[a-z0-9-]{8,64}$` before any file is touched. Request bodies over 64 KiB get a 413. The backend has only the routes the page needs: list schemas, list sessions, read one session, approve, export.
- **The agent reads the person's messages,** as in any chat with that agent. Nothing else leaves the machine through this app.

## Runs on the person's Kiro model

The agent's model is set to `auto`, so it uses the model your Crew is signed in with. The app has no API key setting and no model provider code. The skeleton is used provider-free, to check answers and not to read them. The Crew agent reads the answers.

## Verified live

We ran it in Crew chat. The agent started a tour interview, recorded answers, and caught a changed WhatsApp number as a conflict. The Interviews page then showed both quotes side by side.

### What we learned from a live run

The live chat also showed a flaw. The agent hit the `in-conflict` rejection, and the agent first told the person that a tool had failed. The conflict was not a failure. The check did what it should and kept the second value out of the record. But the old rejection detail only said "resolve the conflict first". It did not name the tool or the path, and it did not carry the two quotes, so the agent had little to go on and reported an error to the person.

Commit 797bedb changed two things. The `in-conflict` rejection now names the exact call (`interview_resolve_conflict`, with the path and `kept` or `incoming`) and carries both quotes. The agent prompt and the skill now say to settle an open conflict before recording anything else from the same reply, and never to tell the person that something failed when the fix is to resolve the conflict.

The wording in the prompt and skill steers the model. It does not bind it, and we have not measured how often a model follows it. The part the code guarantees is that a proposal for a field in conflict is never stored.

The repo also has `node:test` suites for the store, the interview logic, the MCP server and the backend. Run them with `npm test`.

## How it was built

The app was built with Kiro CLI agents from a written spec in `.kiro/specs/crew-app`: `requirements.md`, `design.md` and `tasks.md`. Steering files in `.kiro/steering` (product, tech, structure) set the rules: plain Node with no dependencies for the MCP server and backend, JSDoc types, inline SVG icons only, and never log answer text.

The engine is the [Tot op het Bot](https://github.com/tanDivina/totophetbot) skeleton, MIT, by the same author. It is vendored as one bundle in `vendor/`. It does schema loading, the session state machine, the question planner, the proposal checks, the summary hash, and JSON and Markdown export with an approval guard. The module list is in `vendor/entry.ts.txt`.

This app adds the Crew parts: the tool layer in `lib/interview.mjs`, the shared store, the MCP server, the backend, the page, the agent and the skill.

## Install

You need Kiro Crew 0.14.0 or later and Node.js 20 or later.

```bash
cd ui && npm install && npm run build && cd ..
kirocrew app install /path/to/totophetbot-crew-app
```

Kiro Crew asks you to trust the app because it comes from outside its package. Confirm the prompt for `totophetbot-interviews`, then enable it:

```bash
kirocrew app enable totophetbot-interviews
```

The **Interviews** page appears in the sidebar and the `interviewer` agent appears in the agent picker. Ask it to start an interview.

For a full sample chat, see the [README](../README.md).
