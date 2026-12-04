# Tot op het Bot Interviews

A Kiro Crew app that turns a JSON Schema into an interview. A Crew agent runs it in chat, a few questions at a time, and code checks every value it stores. Only the person approves the final summary. Built for Kiroween 2026.

The engine is the [Tot op het Bot](https://github.com/tanDivina/totophetbot) skeleton (MIT), vendored in `vendor/`.

Features write-up for the Best Kiro Crew App prize: [docs/FEATURES.md](docs/FEATURES.md).

**Demo video (2:58):** https://youtu.be/OoK10rl1yUo (this app is App 5 of 5, from [2:20](https://youtu.be/OoK10rl1yUo?t=140))

**New, December 4 (29 s):** [one pasted voice note, one question, 18 required fields](docs/video/crew-voice-note-to-listing.mp4). The note is a sample, not a real operator.

![Two WhatsApp numbers side by side on the Interviews page. Only the person can choose.](docs/img/interviews-conflict.jpg)

![The interviewer agent, its MCP server and the Interviews page](docs/img/crew-app.jpg)

## Why it exists

A chat model that fills in a form will sometimes invent a value, mishear a number, or settle a contradiction on its own. This app does not trust it to do any of that. The agent asks and reads. It cannot write a value itself. Every value goes through MCP tools, where the skeleton checks it in code, and the person alone signs off on the result.

## Features

- **Code checks every value.** For each proposed value the skeleton checks, in order: the path exists in the schema, the value is valid for the field, the quote really appears in the person's reply, it does not conflict with an earlier answer, and it is not vague. A rejection comes back with a reason the agent must act on.
- **Human-only approval, bound to the summary hash.** The agent has no approve tool. The person approves on the Interviews page against the hash of the summary they are looking at. If any answer changes afterwards, the hash changes and the approval no longer counts.
- **Export only after approval.** JSON and Markdown export are refused until the summary is approved, and refused again if it changed after approval.
- **Runs as a Crew agent.** Tested in the Crew dashboard chat. Because it is a Crew agent, it can also run in the other channels your Crew is connected to (not tested yet).
- **Resumable sessions.** Every session is saved on disk. A session can be picked up again later, in the same or another chat.
- **Paste once.** Values in a pasted voice note or transcript are recorded right away, even for fields asked later, and still checked against the person's own words in any earlier reply.
- **No silent conflicts.** If the person contradicts an earlier answer, the agent shows both values and the person picks. A clear correction is not a conflict: when the person says "make that 5, my sister is joining", the new value replaces the old one and nobody asks "4 or 5?". While a conflict is open, a new value for that field is rejected with both quotes and the exact next call, and the agent settles the conflict before it records anything else from the same reply.
- **Vague answers stay unconfirmed.** "About three hours, maybe more" is stored as proposed and confirmed with the person before it counts. Plain "about three hours" is a normal answer and is saved as 180 minutes.
- **Your own schemas.** Drop a JSON Schema file in the data folder and it appears in the list.
- **Local data.** Sessions are JSON files on your machine. Answer text is never logged.
- **No API key.** The interviewer is a Crew agent, so it runs on the Kiro model your Crew is already signed in with.

Bundled schemas:

| Schema id | Language | What it collects |
|---|---|---|
| `tour-onboarding` | English, Spanish | A tour operator listing: business, contact, tours, prices, policies |
| `devpost-writer` | English | Hackathon submission facts |
| `finca-report` | Spanish | A farm field report |

## Install

You need Kiro Crew 0.14.0 or later and Node.js 20 or later.

```bash
cd ui && npm install && npm run build && cd ..
kirocrew app install /path/to/totophetbot-crew-app
```

Kiro Crew refuses apps from outside its package until you trust them. Confirm the trust prompt for `totophetbot-interviews` when it appears, then enable the app:

```bash
kirocrew app enable totophetbot-interviews
```

The **Interviews** page appears in the sidebar and the `interviewer` agent appears in the agent picker. To run the tests: `npm test`.

## A short chat

On the `tour-onboarding` schema. The agent's tool calls are left out.

> **You:** I'd like to put my tours online. Can you interview me?
>
> **Interviewer:** Happy to. I can run the "Tour listing" interview in English or Spanish. Which do you prefer?
>
> **You:** English.
>
> **Interviewer:** What is the name of your business, as guests should see it? And how should guests contact you to book?
>
> **You:** Sendero Verde Tours. WhatsApp +593 99 000 0000.
>
> **Interviewer:** Which languages do you or your guides speak with guests, and how can guests pay you?
>
> **You:** Spanish and English. Cash on the day or bank transfer.
>
> *...a few rounds later...*
>
> **Interviewer:** How long does the tour last, from the start to coming back?
>
> **You:** About 3 hours, maybe a bit more.
>
> **Interviewer:** I wrote down about 3 hours (180 minutes), but you sounded unsure. Is 180 minutes right, or is there a more exact time?
>
> **You:** 3 and a half hours, 210 minutes.
>
> *...later...*
>
> **Interviewer:** You first said the largest group is 8 people, and now you said 6. Which one is right?
>
> **You:** 6. The boat only fits 6.
>
> *...when every field is answered...*
>
> **Interviewer:** That was the last question. Open the **Interviews** page in the Kiro Crew dashboard, read the summary and approve it there. Tell me when you have, and I will export it for you.
>
> **You:** Approved.
>
> **Interviewer:** Done. Here is your listing as Markdown.

What the code did along the way: the vague duration was stored as proposed until the person confirmed it, the contradicting group size was held as a conflict until the person picked, and the export only worked because the summary was approved and had not changed.

## Add your own schema

Put a JSON Schema file in the `schemas` folder inside the app's data folder:

```
~/.kiro/crew/apps/totophetbot-interviews/data/schemas/my-interview.json
```

The file name without `.json` is the schema id. Use lowercase letters, digits, `-` and `_`, up to 64 characters. A schema in the data folder with the same id as a bundled one replaces it.

Each field carries an `x-interview` block with the question, optional examples per language (`en` and `es`), and an order. English is used when a language has no text. A minimal example:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Customer feedback",
  "type": "object",
  "required": ["product"],
  "properties": {
    "product": {
      "title": "Product",
      "type": "string",
      "minLength": 1,
      "x-interview": {
        "order": 1,
        "question": { "en": "Which product are you talking about?" },
        "examples": { "en": ["The travel mug"] }
      }
    }
  }
}
```

Look at `schemas/tour-onboarding.json` for arrays, objects and cross-field rules. The new schema shows up the next time the agent lists schemas.

## Privacy

- Sessions are plain JSON files in the data folder on the machine that runs Kiro Crew. Nothing is sent to a server by this app.
- Answer text is never written to logs. Error messages name paths and rule keywords, not values.
- The dashboard backend listens on `127.0.0.1` only and checks the gateway's request signature.
- The person's messages are read by the Crew agent's model, as in any chat with that agent. The interview tools themselves make no network calls.
- To delete an interview, delete its file in `data/sessions/`.

## Layout

```
app.json                  manifest
agents/interviewer.json   the Crew agent, with the MCP server declared inline
skills/run-interview/     how the agent runs an interview
mcp/server.mjs            stdio MCP server, the interview_* tools
backend/server.mjs        HTTP backend for the Interviews page
lib/                      session store and interview logic
ui/                       React page, built with Vite
schemas/                  bundled schemas
vendor/                   the Tot op het Bot skeleton bundle (generated, do not edit)
test/                     node:test tests
```

## Credits

The engine is the vendored [Tot op het Bot](https://github.com/tanDivina/totophetbot) skeleton (github.com/tanDivina/totophetbot), MIT, by the same author. Built with Kiro CLI agents and Kiro Crew.

## License

MIT. See `LICENSE`.
