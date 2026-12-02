# Tech

- Kiro Crew app (App Kit), manifest `app.json`, app id `totophetbot-interviews`, Kiro Crew 0.14.0 or later.
- Engine: `vendor/totophetbot-skeleton.mjs`, an esbuild bundle of the MIT skeleton from
  github.com/tanDivina/totophetbot (same author). Never edit it; import from it.
  It is provider-free: schema loading (Ajv 2020 + x-interview), session state machine,
  planner `next`, proposal checks `checkProposal`, summary + sha-256 hash, approve, JSON
  and Markdown export with `requireApproved`. Read `vendor/entry.ts.txt` for the module
  list and the TypeScript sources in ../totophetbot/skeleton/src for signatures.
- MCP server: `mcp/server.mjs`, plain Node 20+ ESM, stdio JSON-RPC 2.0 implementing MCP
  (initialize, notifications/initialized, tools/list, tools/call, ping) by hand. No npm
  dependencies.
- Backend: `backend/server.mjs`, plain Node `node:http`, no dependencies, serves the
  dashboard page's read and approve API.
- Shared store: `lib/store.mjs`, sessions as JSON files in the data folder, atomic writes
  (write temp file then rename), used by both the MCP server and the backend.
- Data folder: env `TOTOPHETBOT_DATA` or `~/.kiro/crew/apps/totophetbot-interviews/data`.
- UI: React page in `ui/` built by Vite to `ui/dist/index.mjs`; React and
  `@kirocrew/app-sdk` are host-provided externals (`useAppApi`, components from
  `@kirocrew/app-sdk/ui`).
- Tests: `node --test` (node:test + node:assert), no network, no extra dependencies.
- JavaScript with JSDoc types. No em dashes in any text. No emoji or stock icon sets in
  the UI: inline SVG only. Never log answer text.
