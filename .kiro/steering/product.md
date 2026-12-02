# Product: Tot op het Bot Interviews (Kiro Crew app)

A Kiro Crew app that turns a JSON Schema into an interview a Crew agent runs in chat
(dashboard chat, Slack, WhatsApp or any channel Crew is connected to). The agent asks
and reads the person's answers; every value it wants to store goes through the app's
MCP tools, where the Tot op het Bot skeleton checks it in code: is the path in the
schema, is the value valid, is the quote really in the reply, does it conflict with
an earlier answer, is it vague. Only the person can approve the final summary, on the
app's dashboard page, and only an approved, unchanged summary can be exported.

Bundled schemas: tour-onboarding (English, tour operator listing), devpost-writer
(hackathon submission facts), finca-report (Spanish farm field report). People can add
their own schema files to the app's data folder.

Users: small business owners and makers who would rather answer questions in chat than
fill in a long form, and the people who need clean, checked records from them.
