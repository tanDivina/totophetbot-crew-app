# Structure

- `app.json` manifest
- `vendor/` skeleton bundle (generated, do not edit) and its entry list
- `lib/` shared code: `store.mjs` (sessions on disk), `interview.mjs` (tool logic on top of the skeleton)
- `mcp/server.mjs` stdio MCP server exposing the interview tools
- `backend/server.mjs` HTTP backend for the dashboard page
- `ui/` React dashboard page (Vite)
- `agents/interviewer.json` the Crew agent that runs interviews
- `skills/run-interview/SKILL.md` how to run an interview with the tools
- `schemas/` bundled schemas
- `test/` node:test tests
- `.kiro/` steering and specs
