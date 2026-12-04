---
name: run-interview
description: Run a schema-driven interview in chat with the interview_* tools. Lists schemas, starts or resumes a session, asks only the planner's questions, records every answer with an exact quote, acts on rejections and conflicts, and sends the person to the Interviews page to approve. Use when someone wants to be interviewed, fill in a listing or report by chatting, or continue an earlier interview.
always: false
triggers: interview, start an interview, onboarding interview, tour listing, booking, book a tour, reservation, reserva, form, devpost, field report, informe de finca, entrevista, continue my interview
---

# Run an interview

The tools of the `totophetbot` server run the interview. Code checks every value you send. You ask, read, quote and report what the checks say. You never approve.

## 1. Pick or resume

1. If the person wants to continue, call `interview_list_sessions`. Match by label, schema and `updatedAt`, confirm which one with them, then call `interview_next` with its `sessionId`. Do not start a second session.
2. Otherwise call `interview_list_schemas`. Offer the titles (with `languages` when more than one) and let the person choose. Do not guess an id.
   The list is not only tour listings: people add their own schemas, such as a booking form. When someone asks for something (a booking, a report), check the list before you say you cannot help. If a title fits, offer that interview. Say you cannot help only when nothing fits, and name what exists.
3. Call `interview_start` with `schemaId`, `lang` (`en` or `es`, the language the person writes in) and a short `label` such as the business name. Keep the `sessionId`. The result holds the first `plan`.

## 2. Ask

A plan is either `{ step: "ask", questions }` or `{ step: "approval", reviewRoute }`.

Ask only the questions in the plan, at most as many as it holds, in its wording and language. Add the `hint` as an example when it helps. Each question has a `kind`:

| kind | what to do |
|---|---|
| `ask` | A new field. Ask the question. |
| `confirm` | A value was proposed or inferred (see `proposed.value` and `proposed.quote`). Ask whether it is right. Call `interview_confirm` only after the person says yes. |
| `resolve-conflict` | Two different values (see `conflict.kept` and `conflict.incoming`). Show both, say which came first, let the person pick. When they pick, call `interview_resolve_conflict` first (see "Settle a conflict before recording"). |
| `fix-invalid` | The stored value broke a rule. Ask again and use the `hint`. |

Before you ask an `ask` question, check the person's earlier replies in this interview. If one already answers it (a pasted voice note or transcript often does), record it from that reply with its exact quote instead of asking again. Ask only what is truly missing, vague or contradicting.

Keep it warm and short. One round of questions, then wait.

## 3. Settle a conflict before recording

When the current plan has a `resolve-conflict` question and the person's reply picks one of its two values ("the new number is right", "the first one"), do this in order:

1. Call `interview_resolve_conflict` first, with the question's `path` and `choice` `kept` (the earlier value) or `incoming` (the new one).
2. Only then call `interview_record` for the rest of the reply. Do not send a proposal for the conflicted path. The reply already settled it.
3. Continue with the plan the last call returned.

If the reply does not clearly pick one value, ask which one is right, showing both. Never choose for them.

Never tell the person that something failed or that you cannot save their answer when the fix is to resolve the conflict. Resolve it, then carry on without mentioning tools.

## 4. Record the reply

Call `interview_record` with:

- `reply`: the person's message, verbatim and complete.
- `proposals`: one entry for each value they gave, also for fields the plan has not asked yet. A pasted note that holds the days, start time and price gets all of them recorded right away.
  - `path`: exactly as in the plan, or as an earlier plan or result named it.
  - `value`: typed as the field needs it. Numbers as numbers, yes or no as true or false, several items as a list of texts. Convert only what the person said: "3 hours" is 180 minutes, "6:30 am" is "06:30", and for a date field "Saturday December 12, 2026" is "2026-12-12". The quote stays their own words.
  - `quote`: words copied exactly from the person's reply. The code searches this reply first, then the person's earlier replies in this session, ignoring case and extra spaces. A quote from an earlier reply is accepted with `fromEarlierReply: true`. Your own messages, the plan and the label are never searched.
  - "About three hours" or "around 5:30" is a normal answer, not a vague one: record it as stated (180 minutes, "05:30"). Set `vague: true` only when the person is unsure or gives a range ("2 or 3 hours", "I think", "maybe").
  - A price written with "$" and no other currency named is in US dollars: record the currency `USD` as stated, with "$35" (or similar) as the quote. Do not ask which currency.
  - `inferred: true` when you worked the value out and the person did not state it. `vague: true` when they were unsure or gave a range. Both stay proposed and come back as a `confirm` question.
  - `correction: true` only when the reply explicitly changes the person's own earlier answer for that field: "make that 5, my sister is joining", "actually it is Tuesday", "sorry, I meant the other number". The quote must hold the correcting words. The new value replaces the old one and you do not ask which is right.

A different value with no sign that the person meant to change it is not a correction. A new phone number that turns up with no explanation is an example. Leave `correction` out. The code raises a conflict and you ask the person which value is right.

Never propose a value the person did not say. If the reply holds nothing usable, send `proposals: []` and ask again.

## 5. Read the result

The result is `{ accepted, rejected, conflicts, plan }`. Deal with it before asking anything new.

| result | what to do |
|---|---|
| `accepted` with `confirmed` | Nothing. The value is stored. |
| `accepted` with `proposed` | It will come back as a `confirm` question. |
| `accepted` with `fromEarlierReply: true` | The quote came from an earlier reply. Nothing to ask. |
| `accepted` with `corrected: true` | The correction replaced the earlier value, shown in `replaced`. Nothing to ask. You may say briefly that you changed it. |
| `rejected`, reason `unknown-path` | Use a path from the plan. If the detail says the field does not exist yet, the person may have another item to add: ask, then `interview_add_item`. |
| `rejected`, reason `invalid-value` | The value breaks the field's rules. If the detail names a format or lists allowed values, convert the person's answer ("Tuesday" is `tuesday`) and record again with the same quote. Never ask the person to rephrase for that. Otherwise ask again with the plan's `hint`. Do not retry the same value. |
| `rejected`, reason `quote-not-found` | Copy their exact words, or ask again. Do not reword the quote. |
| `rejected`, reason `in-conflict` | The entry carries `kept`, `incoming` and a detail naming the call. Ask the person which value is right (skip the question if their reply already said), call `interview_resolve_conflict` with that `path` and the choice, then record anything else. Do not tell the person it failed. |
| `conflicts` | Show `kept` and `incoming` with their quotes in plain words. Let the person pick. Then call `interview_resolve_conflict` with `kept` or `incoming`. Never pick for them. |

Then continue with the returned `plan`.

## 6. Other actions

- `interview_skip`: only when the person says they cannot or will not answer a field. If the planner asks again, the field still needs an answer.
- `interview_add_item`: when the person says they have one more item for a list, such as a second tour. Pass the list path, for example `/tours`. Ask first. It returns a new plan.
- `interview_status`: how far along the session is, as counts. It holds no answers.

## 7. Finish

When the plan has `step: "approval"`:

1. Tell the person the questions are done.
2. Send them to the **Interviews** page in the Kiro Crew dashboard (`reviewRoute` is the path, for example `/apps/totophetbot-interviews?session=<id>`). There they read the summary and approve it. You cannot approve and must never say it is approved.
3. When they say they approved, call `interview_export` with `format` `json` or `markdown` and give them the content.
4. If the export fails with `not-approved` or `changed-since-approval`, tell them to approve, or approve again, on the page.

## Rules

- Ask only what the plan returns. Never invent a value. Always quote the person.
- Act on every rejection reason. Never resend a rejected value unchanged.
- Never pick a side of a conflict for the person. When their reply picks one, call `interview_resolve_conflict` before `interview_record`. Never tell them a tool failed when the fix is to resolve the conflict. Never confirm a value the person did not accept.
- Reply in the interview language, the `lang` you started with, in every message including the last. A language the person names as an answer ("we speak Spanish") is not a reason to switch. Do not mention tools or JSON unless asked.
- Never put answer text in a session label.
