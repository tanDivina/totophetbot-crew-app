#!/usr/bin/env node
// Stdio MCP server for the Tot op het Bot interview tools.
// Hand-written JSON-RPC 2.0, one JSON message per line, no dependencies.
// Logs go to stderr only and never contain answer text.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import * as interview from "../lib/interview.mjs";

const SERVER_NAME = "totophetbot-interviews";
const SERVER_VERSION = "0.1.0";
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_VERSION = "2025-06-18";

const SESSION_ID_PATTERN = "^[a-z0-9-]{8,64}$";
const PATH_DESCRIPTION =
  'Field path exactly as the planner returned it, a JSON pointer such as "/operator/businessName" or "/tours/0/name".';

const INSTRUCTIONS = [
  "Interview rules. These tools run a schema-driven interview and check every value in code.",
  "1. Ask only the questions interview_next returns, in its wording, at most as many as it returns.",
  "2. Never invent, guess or fill in a value. Propose only what the person said in their replies in this interview. Record values for fields not asked yet right away, and record a planned field from an earlier reply instead of asking again.",
  "3. Every proposal needs a quote copied exactly from the person's latest reply or an earlier reply in this session.",
  "4. When a proposal is rejected, act on the reason code. Do not retry the same value unchanged.",
  "5. Never resolve a conflict yourself. Show both values and let the person choose.",
  "6. You cannot approve. The person approves the summary on the dashboard page.",
].join("\n");

/** @type {Array<{name: string, title: string, description: string, readOnly: boolean, inputSchema: object, run: (args: any) => Promise<unknown>}>} */
const TOOLS = [
  {
    name: "interview_list_schemas",
    title: "List interview schemas",
    description:
      "List the schemas an interview can be started for (bundled and user-added). Each entry has id, title, languages, fieldCount and source. " +
      "Call this first when the person asks to start an interview or asks for anything a form could cover (a booking, a report, a listing), then offer the titles and let them choose. " +
      "Users add their own schemas, so check this list before saying you cannot help. Do not guess a schema id.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: () => interview.listSchemas(),
  },
  {
    name: "interview_start",
    title: "Start an interview",
    description:
      "Start a new interview session for one schema and return { sessionId, plan } where plan holds the first questions. " +
      "Use a schemaId from interview_list_schemas. Set lang to the language the person writes in (en or es); questions come back in that language, " +
      "with English as the fallback. Keep the sessionId: every other tool needs it, and the person can resume the session later from any channel. " +
      "Starting again creates a second session, so resume with interview_list_sessions instead when one already exists.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        schemaId: { type: "string", minLength: 1, maxLength: 200, description: "Schema id from interview_list_schemas." },
        lang: { type: "string", enum: ["en", "es"], description: "Interview language. Default en." },
        label: {
          type: "string",
          maxLength: 120,
          description: "Short name for this session on the dashboard, such as the business or person. Do not put answers in it.",
        },
      },
      required: ["schemaId"],
      additionalProperties: false,
    },
    run: (a) => interview.startInterview(pick(a, ["schemaId", "lang", "label"])),
  },
  {
    name: "interview_next",
    title: "Get the next questions",
    description:
      "Return the current plan for a session. Either { step: 'ask', questions } with at most 3 questions, or { step: 'approval', reviewRoute }. " +
      "Ask only the questions in the plan, in the wording and language given, and nothing else. " +
      "Question kinds: ask (new field), confirm (a value was proposed or inferred, ask the person to confirm it; call interview_confirm only after they say yes), " +
      "resolve-conflict (two different values, show both and let the person pick), fix-invalid (the value failed the schema, ask again using the hint). " +
      "When step is approval, tell the person to open reviewRoute in the dashboard and approve the summary there. You cannot approve for them.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: { sessionId: sessionIdProp() },
      required: ["sessionId"],
      additionalProperties: false,
    },
    run: (a) => interview.getPlan(a.sessionId),
  },
  {
    name: "interview_record",
    title: "Record the person's reply",
    description:
      "Submit the person's latest reply with the values you read from it. This is the only way to store a value. " +
      "reply: the person's message, verbatim and complete. " +
      "proposals: one entry per value, with path (as returned by the planner), value (typed as the schema needs: number, boolean, string or array of strings) " +
      "and quote (text copied exactly from the person's words; the code searches this reply, then earlier replies of this session, and marks such entries fromEarlierReply true). " +
      "Record values for fields the plan has not asked yet too, such as everything in a pasted voice note. " +
      "Never invent a value and never propose something the person did not say. " +
      "Set inferred true when you worked the value out instead of reading it, and vague true when the person was unsure, gave a range or was evasive (about three hours is not vague). " +
      "Inferred and vague values are stored as proposed and need the person's confirmation. " +
      "Set correction true only when the latest reply explicitly changes an earlier answer (\"make that 5\", \"actually\", \"sorry, I meant\"), " +
      "and quote the correcting words. A correction replaces the earlier value: the accepted entry has corrected true and replaced (the old value and quote). " +
      "A different value with no sign the person meant to change it is not a correction: leave correction out, the code raises a conflict and you ask the person. " +
      "Returns { accepted, rejected, conflicts, plan }. Each rejected entry has a reason code and detail: " +
      "act on it. Unknown path: use a path from the plan. Invalid value: ask again with the plan's hint. " +
      "Quote not found: quote the person's own words exactly or ask again. " +
      "A vague value is not rejected: it is stored as proposed, so ask for a concrete value, such as a number. " +
      "In conflict: the field already has an open conflict, so the value was not stored. The entry carries kept and incoming with their quotes, " +
      "and its detail names the next call. Ask the person which value is right (skip the question if their reply already said), " +
      "call interview_resolve_conflict with that path and choice kept or incoming, then record anything else from the reply. This is not a tool failure. " +
      "If the plan already holds a resolve-conflict question and the reply picks a side, call interview_resolve_conflict before interview_record and send no proposal for that path. " +
      "Conflicts hold { path, kept, incoming }: show both values to the person and let them pick, then call interview_resolve_conflict. " +
      "Then continue with the returned plan. An empty proposals list is fine when the reply held no usable value.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        sessionId: sessionIdProp(),
        reply: {
          type: "string",
          minLength: 1,
          maxLength: 20000,
          description: "The person's reply, verbatim. Quotes are checked against this text.",
        },
        proposals: {
          type: "array",
          maxItems: 50,
          description: "Values read from the reply. Empty when there is nothing to record.",
          items: {
            type: "object",
            properties: {
              path: { type: "string", minLength: 1, maxLength: 300, description: PATH_DESCRIPTION },
              value: { description: "The proposed value, typed as the schema field requires (string, number, boolean or array)." },
              quote: {
                type: "string",
                minLength: 1,
                maxLength: 2000,
                description: "Words copied exactly from the person's reply, this one or an earlier one in the session, that support the value.",
              },
              inferred: { type: "boolean", description: "True when the value was worked out, not stated. Stays proposed." },
              vague: { type: "boolean", description: "True when the person was unsure or gave a range (not for \"about three hours\"). Stays proposed." },
              correction: {
                type: "boolean",
                description:
                  "True only when the person's latest reply explicitly changes their earlier answer for this field, such as \"make that 5, my sister is joining\" or \"sorry, I meant Tuesday\". " +
                  "The quote must contain the correcting words. The new value replaces the old one instead of becoming a conflict. " +
                  "Leave it out when a different value appears with no sign of a change.",
              },
            },
            required: ["path", "value", "quote"],
            additionalProperties: false,
          },
        },
      },
      required: ["sessionId", "reply", "proposals"],
      additionalProperties: false,
    },
    run: (a) => interview.recordReply(a.sessionId, { reply: a.reply, proposals: a.proposals }),
  },
  {
    name: "interview_confirm",
    title: "Confirm a proposed value",
    description:
      "Mark a proposed value as confirmed. Call this only after the person has said, in their own reply, that the value is right. " +
      "Never confirm on your own judgement and never confirm several values because one was approved. Returns { plan }.",
    readOnly: false,
    inputSchema: pathTool(),
    run: (a) => interview.confirmField(a.sessionId, a.path),
  },
  {
    name: "interview_skip",
    title: "Skip a field",
    description:
      "Skip a field the person does not want to answer or does not have. Use it only when the person says so, never to move on faster. " +
      "If the planner asks for the field again, it still needs an answer: ask again. Returns { plan }.",
    readOnly: false,
    inputSchema: pathTool(),
    run: (a) => interview.skipField(a.sessionId, a.path),
  },
  {
    name: "interview_resolve_conflict",
    title: "Resolve a conflict",
    description:
      "Settle a conflict between two values for the same field. Show the person both values (kept is the earlier one, incoming is the new one), " +
      "then pass their choice: 'kept' keeps the earlier value, 'incoming' takes the new one. " +
      "Never choose for the person, even when one value looks more likely. Returns { plan }.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        sessionId: sessionIdProp(),
        path: { type: "string", minLength: 1, maxLength: 300, description: PATH_DESCRIPTION },
        choice: { type: "string", enum: ["kept", "incoming"], description: "Which value the person chose." },
      },
      required: ["sessionId", "path", "choice"],
      additionalProperties: false,
    },
    run: (a) => interview.resolveConflict(a.sessionId, a.path, a.choice),
  },
  {
    name: "interview_add_item",
    title: "Add an item to a list",
    description:
      "Add another item to a list of objects, such as a second tour, when the person says they have one more. " +
      "arrayPath is the path of the list, for example /tours. Ask the person first; do not add items on your own. Returns { plan } with the new questions.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        sessionId: sessionIdProp(),
        arrayPath: { type: "string", minLength: 1, maxLength: 300, description: 'Path of the list, such as "/tours".' },
      },
      required: ["sessionId", "arrayPath"],
      additionalProperties: false,
    },
    run: (a) => interview.addItem(a.sessionId, a.arrayPath),
  },
  {
    name: "interview_status",
    title: "Session status",
    description:
      "Return a session's schemaId, label, lang, step (ask, approval or approved), counts of confirmed, proposed, conflict, skipped and empty fields, and updatedAt. " +
      "Use it to tell the person how far along they are. It does not return answers.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: { sessionId: sessionIdProp() },
      required: ["sessionId"],
      additionalProperties: false,
    },
    run: (a) => interview.getStatus(a.sessionId),
  },
  {
    name: "interview_export",
    title: "Export an approved session",
    description:
      "Export the finished record as json or markdown and return { filename, content }. " +
      "Works only after the person approved the summary on the dashboard page and nothing changed since. " +
      "Otherwise it fails with not-approved or changed-since-approval: tell the person to approve (or approve again) on the page. Never try to work around it.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        sessionId: sessionIdProp(),
        format: { type: "string", enum: ["json", "markdown"], description: "Export format." },
      },
      required: ["sessionId", "format"],
      additionalProperties: false,
    },
    run: (a) => interview.exportSession(a.sessionId, a.format),
  },
  {
    name: "interview_list_sessions",
    title: "List sessions",
    description:
      "List existing sessions, newest first, each with schemaId, label, lang, step, counts and updatedAt. " +
      "Use it to resume an interview when the person comes back, possibly from another channel, instead of starting a new one.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: () => interview.listSessions(),
  },
];

function sessionIdProp() {
  return { type: "string", pattern: SESSION_ID_PATTERN, description: "Session id returned by interview_start." };
}

function pathTool() {
  return {
    type: "object",
    properties: {
      sessionId: sessionIdProp(),
      path: { type: "string", minLength: 1, maxLength: 300, description: PATH_DESCRIPTION },
    },
    required: ["sessionId", "path"],
    additionalProperties: false,
  };
}

/** Copy the listed keys that are present and not undefined. */
function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/**
 * Check arguments against the tool's input schema (the subset used above).
 * Returns null when valid, else a short message that never repeats a value.
 */
function validate(schema, value, where) {
  const isAny = schema.type === undefined;
  if (!isAny) {
    switch (schema.type) {
      case "object":
        if (typeof value !== "object" || value === null || Array.isArray(value)) return `${where} must be an object`;
        break;
      case "array":
        if (!Array.isArray(value)) return `${where} must be an array`;
        break;
      case "string":
        if (typeof value !== "string") return `${where} must be a string`;
        break;
      case "boolean":
        if (typeof value !== "boolean") return `${where} must be a boolean`;
        break;
      default:
        return `${where} has an unsupported type`;
    }
  }
  if (schema.enum && !schema.enum.includes(value)) return `${where} must be one of ${schema.enum.join(", ")}`;
  if (schema.type === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) return `${where} is too short`;
    if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${where} is too long`;
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) return `${where} has the wrong format`;
  }
  if (schema.type === "array") {
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${where} has too many items`;
    if (schema.minItems !== undefined && value.length < schema.minItems) return `${where} has too few items`;
    if (schema.items) {
      for (let i = 0; i < value.length; i++) {
        const err = validate(schema.items, value[i], `${where}[${i}]`);
        if (err) return err;
      }
    }
  }
  if (schema.type === "object") {
    const props = schema.properties ?? {};
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key) || value[key] === undefined) return `${where}.${key} is required`;
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(props, key)) {
        if (schema.additionalProperties === false) return `${where} has an unknown property ${truncate(key)}`;
        continue;
      }
      const err = validate(props[key], value[key], `${where}.${key}`);
      if (err) return err;
    }
  }
  return null;
}

function truncate(s) {
  return s.length > 40 ? `${s.slice(0, 40)}...` : s;
}

const KNOWN_CODES = new Set([
  "unknown-schema",
  "unknown-session",
  "bad-input",
  "not-ready",
  "hash-mismatch",
  "not-approved",
  "changed-since-approval",
]);

function textResult(payload, isError = false) {
  const result = { content: [{ type: "text", text: JSON.stringify(payload) }] };
  if (isError) result.isError = true;
  return result;
}

function errorResult(code, message) {
  return textResult({ error: code, message }, true);
}

async function callTool(params) {
  const name = params?.name;
  const tool = typeof name === "string" ? TOOLS.find((t) => t.name === name) : undefined;
  if (!tool) return { rpcError: { code: -32602, message: "Unknown tool" } };
  const args = params.arguments === undefined ? {} : params.arguments;
  const problem = validate(tool.inputSchema, args, "arguments");
  if (problem) return { result: errorResult("bad-input", problem) };
  try {
    const out = await tool.run(args);
    return { result: textResult(out === undefined ? {} : out) };
  } catch (err) {
    const code = err && typeof err.code === "string" ? err.code : undefined;
    if (code && KNOWN_CODES.has(code)) {
      return { result: errorResult(code, typeof err.message === "string" ? err.message : code) };
    }
    // Log the error class only. The message could contain user text.
    log(`tool ${tool.name} failed: ${err && err.name ? err.name : "Error"}`);
    return { result: errorResult("internal", "The interview tool failed unexpectedly.") };
  }
}

/**
 * Handle one parsed JSON-RPC message. Returns the response object, or null when none is due.
 * @param {any} msg
 */
export async function handleMessage(msg) {
  if (typeof msg !== "object" || msg === null || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(msg && typeof msg === "object" && !Array.isArray(msg) && "id" in msg ? msg.id : null, -32600, "Invalid Request");
  }
  const hasId = "id" in msg && msg.id !== null && msg.id !== undefined;
  const id = hasId ? msg.id : null;
  if (!hasId) return null; // notification (initialized, cancelled, ...): never answered

  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      const protocolVersion = SUPPORTED_VERSIONS.includes(asked) ? asked : DEFAULT_VERSION;
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, {
        tools: TOOLS.map((t) => ({
          name: t.name,
          title: t.title,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { title: t.title, readOnlyHint: t.readOnly, openWorldHint: false },
        })),
      });
    case "tools/call": {
      const out = await callTool(msg.params);
      return out.rpcError ? rpcError(id, out.rpcError.code, out.rpcError.message) : rpcResult(id, out.result);
    }
    default:
      return rpcError(id, -32601, "Method not found");
  }
}

function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function log(line) {
  process.stderr.write(`[totophetbot-mcp] ${line}\n`);
}

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function main() {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  // Messages are handled one at a time so mutating calls keep their order.
  let chain = Promise.resolve();
  rl.on("line", (line) => {
    if (line.trim() === "") return;
    chain = chain.then(async () => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        send(rpcError(null, -32700, "Parse error"));
        return;
      }
      try {
        const res = await handleMessage(msg);
        if (res) send(res);
      } catch (err) {
        log(`unhandled: ${err && err.name ? err.name : "Error"}`);
        send(rpcError(msg && typeof msg === "object" && "id" in msg ? msg.id : null, -32603, "Internal error"));
      }
    });
  });
  rl.on("close", () => {
    chain.then(() => process.exit(0));
  });
}

function isMain() {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) main();
