/**
 * Interview tool logic on top of the Tot op het Bot skeleton (vendor/totophetbot-skeleton.mjs).
 * Used by the MCP server and by the dashboard backend. Every function is async and returns plain
 * JSON. Every mutating call reads the session, applies skeleton transitions, runs `checkRecord`,
 * writes, and returns. Errors are `InterviewError` with a code and a short message that never
 * carries answer text. Nothing here logs.
 *
 * Schema ids: the id the app lists and accepts is the schema file name without `.json`
 * (for example "tour-onboarding"). It is stored as `schemaId` in the session record. The skeleton
 * session keeps the schema's own `$id` separately.
 */

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sk from "../vendor/totophetbot-skeleton.mjs";
import * as store from "./store.mjs";

/**
 * @typedef {"unknown-schema"|"unknown-session"|"bad-input"|"not-ready"|"hash-mismatch"|"not-approved"|"changed-since-approval"} InterviewErrorCode
 *
 * @typedef {{ value: unknown, quote: string }} Quoted
 *
 * @typedef {object} PlanQuestion
 * @property {string} path
 * @property {"ask"|"confirm"|"resolve-conflict"|"fix-invalid"} kind
 * @property {string} text  The question, from `x-interview.question` for the language, else English, else the field title.
 * @property {string} [title]  The field title.
 * @property {string} [hint]  The examples for the language, joined with "; ".
 * @property {{ value: unknown, quote: string, reason: string, assumption?: string }} [proposed]  Kind "confirm" only.
 * @property {{ kept: Quoted, incoming: Quoted }} [conflict]  Kind "resolve-conflict" only.
 * @property {"value"|"rule"} [invalidBy]  Kind "fix-invalid" only.
 *
 * @typedef {{ step: "ask", questions: PlanQuestion[] } | { step: "approval", reviewRoute: string }} Plan
 *
 * @typedef {object} Status
 * @property {string} sessionId
 * @property {string} schemaId
 * @property {string} label
 * @property {string} lang
 * @property {"interviewing"|"approval"|"approved"} step
 * @property {{ confirmed: number, proposed: number, conflict: number, skipped: number, empty: number }} counts
 * @property {string} updatedAt
 */

export class InterviewError extends Error {
  /**
   * @param {InterviewErrorCode} code
   * @param {string} message  Short, without answer text.
   */
  constructor(code, message) {
    super(message);
    this.name = "InterviewError";
    this.code = code;
  }
}

const BUNDLED_DIR = fileURLToPath(new URL("../schemas/", import.meta.url));
const SCHEMA_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MAX_REPLY_CHARS = 100_000;
const MAX_PROPOSALS = 100;
const MAX_LABEL_CHARS = 120;

const REJECTION_DETAIL = {
  "unknown-path": "the path is not a field of this schema; use a path from the plan",
  "quote-not-found": "the quote does not appear in the reply; copy the person's words exactly",
  "invalid-value": "the value does not satisfy the field's rules",
  "in-conflict": "this field is in conflict; resolve the conflict first",
  "not-in-session": "this field does not exist yet; add the array item first",
};

/** The detail of an in-conflict rejection. Names the next call exactly. Carries the path only, no values. */
const conflictDetail = (/** @type {string} */ fieldPath) =>
  `this field is in conflict; ask the person which value is right, then call interview_resolve_conflict with path "${fieldPath}" and choice "kept" or "incoming"`;

// ---------------------------------------------------------------- small helpers

/** @param {unknown} v @returns {v is Record<string, any>} */
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

const badInput = (/** @type {string} */ message) => new InterviewError("bad-input", message);

/** @param {unknown} id */
function assertId(id) {
  if (!store.isValidId(id)) throw badInput("invalid session id");
}

/** @param {unknown} p */
function assertPath(p) {
  if (typeof p !== "string" || p === "") throw badInput("path must be a non-empty string");
}

/** @param {string} sessionId */
const reviewRoute = (sessionId) => `/apps/${store.APP_ID}?session=${sessionId}`;

/** Turn skeleton and store errors into InterviewError. Anything else passes through. */
function translate(/** @type {unknown} */ e) {
  if (e instanceof InterviewError) return e;
  if (e instanceof sk.SessionError) {
    if (e.code === "invalid-session") return new InterviewError("unknown-session", "the session data is damaged");
    if (e.code === "schema-mismatch") {
      return new InterviewError("unknown-schema", "the schema changed since this session started");
    }
    return badInput(e.message); // names paths and statuses, never values
  }
  if (e instanceof sk.ExportError) {
    if (e.code === "not-approved") return new InterviewError("not-approved", e.message);
    if (e.code === "changed-since-approval") return new InterviewError("changed-since-approval", e.message);
    return new InterviewError("unknown-schema", "the session belongs to a different schema");
  }
  if (e instanceof sk.SummaryError) {
    return new InterviewError("not-ready", "some fields still need an answer, a confirmation or a fix");
  }
  if (e instanceof store.StoreError) {
    if (e.code === "corrupt") return new InterviewError("unknown-session", "the session file is damaged");
    return badInput(e.message);
  }
  return e;
}

/** @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
async function run(fn) {
  try {
    return await fn();
  } catch (e) {
    throw translate(e);
  }
}

/** One writer per session at a time inside this process. */
const locks = new Map();

/** @template T @param {string} key @param {() => Promise<T>} fn @returns {Promise<T>} */
function withLock(key, fn) {
  const previous = locks.get(key) ?? Promise.resolve();
  const result = previous.then(() => fn());
  const tail = result.then(
    () => undefined,
    () => undefined,
  );
  locks.set(key, tail);
  tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return result;
}

// ---------------------------------------------------------------- schemas

/** @type {Map<string, { sig: string, loaded: any }>} */
const schemaCache = new Map();

/** Load and cache one schema file. Returns null when it is missing or is not a usable schema. */
async function loadSchemaFile(/** @type {string} */ file) {
  let info;
  try {
    info = await stat(file);
  } catch {
    return null;
  }
  if (!info.isFile()) return null;
  const sig = `${info.mtimeMs}:${info.size}`;
  const hit = schemaCache.get(file);
  if (hit && hit.sig === sig) return hit.loaded;
  try {
    const loaded = sk.loadSchema(JSON.parse(await readFile(file, "utf8")));
    schemaCache.set(file, { sig, loaded });
    return loaded;
  } catch {
    schemaCache.delete(file);
    return null;
  }
}

/** Valid schema ids (file stems) in a folder, sorted. */
async function schemaIdsIn(/** @type {string} */ dir) {
  let names;
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(".json"))
    .map((n) => n.slice(0, -".json".length))
    .filter((id) => SCHEMA_ID_PATTERN.test(id))
    .sort();
}

/** The language tags a schema has question or example text for, "en" first. Falls back to ["en"]. */
function languagesOf(/** @type {any} */ loaded) {
  const tags = new Set();
  for (const info of loaded.fields({ arrays: {} })) {
    for (const value of [info.hint.question, info.hint.examples]) {
      if (isObject(value)) for (const tag of Object.keys(value)) tags.add(tag.toLowerCase());
    }
  }
  const list = [...tags].sort((a, b) => (a === "en" ? -1 : b === "en" ? 1 : a < b ? -1 : a > b ? 1 : 0));
  return list.length > 0 ? list : ["en"];
}

const titleOfSchema = (/** @type {any} */ loaded, /** @type {string} */ id) =>
  typeof loaded.schema.title === "string" && loaded.schema.title !== "" ? loaded.schema.title : id;

/**
 * Every usable schema: bundled ones, then user ones from `<data>/schemas`. A user schema with the
 * same id replaces the bundled one. Unreadable or invalid schema files are left out.
 */
async function schemaRegistry() {
  /** @type {Map<string, { id: string, source: "bundled"|"user", loaded: any }>} */
  const registry = new Map();
  /** @type {["bundled"|"user", string][]} */
  const folders = [
    ["bundled", BUNDLED_DIR],
    ["user", path.join(store.dataDir(), "schemas")],
  ];
  for (const [source, dir] of folders) {
    for (const id of await schemaIdsIn(dir)) {
      const loaded = await loadSchemaFile(path.join(dir, `${id}.json`));
      if (loaded) registry.set(id, { id, source, loaded });
    }
  }
  return registry;
}

/** Find one schema by id: user folder first, then bundled. Throws unknown-schema. */
async function findSchema(/** @type {unknown} */ id) {
  if (typeof id !== "string" || !SCHEMA_ID_PATTERN.test(id)) throw new InterviewError("unknown-schema", "unknown schema");
  const user = await loadSchemaFile(path.join(store.dataDir(), "schemas", `${id}.json`));
  if (user) return user;
  const bundled = await loadSchemaFile(path.join(BUNDLED_DIR, `${id}.json`));
  if (bundled) return bundled;
  throw new InterviewError("unknown-schema", "unknown schema");
}

/** @returns {Promise<{ id: string, title: string, languages: string[], fieldCount: number, source: "bundled"|"user" }[]>} */
export function listSchemas() {
  return run(async () => {
    const registry = await schemaRegistry();
    return [...registry.values()]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(({ id, source, loaded }) => ({
        id,
        title: titleOfSchema(loaded, id),
        languages: languagesOf(loaded),
        fieldCount: loaded.fields({ arrays: {} }).length,
        source,
      }));
  });
}

// ---------------------------------------------------------------- localized text and sections

/** A localized value for a language: exact or same primary tag, else English, else the first entry. */
function pickLocalized(/** @type {any} */ value, /** @type {string} */ lang) {
  if (value === undefined || !isObject(value)) return value;
  const primary = (/** @type {string} */ tag) => (tag.split("-")[0] ?? "").toLowerCase();
  const wanted = lang.toLowerCase();
  const has = Object.keys(value).some((k) => k.toLowerCase() === wanted || primary(k) === primary(wanted));
  return sk.pickText(value, has ? lang : "en");
}

const unescapePointer = (/** @type {string} */ s) => s.replace(/~1/g, "/").replace(/~0/g, "~");
const isIndex = (/** @type {string} */ s) => /^(0|[1-9]\d*)$/.test(s);

/** Follow local `$ref`s, siblings of the `$ref` win. Stops quietly on anything it cannot resolve. */
function derefLocal(/** @type {any} */ root, /** @type {any} */ node) {
  let current = node;
  for (let i = 0; i < 16 && isObject(current) && typeof current.$ref === "string"; i++) {
    const ref = current.$ref;
    let target;
    if (ref === "#") target = root;
    else if (ref.startsWith("#/")) {
      target = root;
      for (const raw of ref.slice(2).split("/")) {
        let segment = raw;
        try {
          segment = decodeURIComponent(raw);
        } catch {
          // keep the raw segment
        }
        target = isObject(target) ? target[unescapePointer(segment)] : undefined;
      }
    }
    if (!isObject(target)) break;
    const { $ref: _dropped, ...siblings } = current;
    current = { ...target, ...siblings };
  }
  return current;
}

/**
 * The section a field belongs to: titles of its ancestors joined with " / ", array items numbered
 * from 1 ("Tours 1 / Meeting point"). Top-level fields belong to the schema title, else "General".
 */
function sectionOf(/** @type {any} */ loaded, /** @type {string} */ fieldPath) {
  const root = loaded.schema;
  const rootTitle = typeof root.title === "string" && root.title !== "" ? root.title : "General";
  const segments = fieldPath.slice(1).split("/").slice(0, -1);
  if (segments.length === 0) return rootTitle;

  let node = derefLocal(root, root);
  /** @type {string[]} */
  const parts = [];
  for (const raw of segments) {
    if (isIndex(raw) && parts.length > 0) {
      parts[parts.length - 1] = `${parts[parts.length - 1]} ${Number(raw) + 1}`;
      continue;
    }
    const name = unescapePointer(raw);
    const properties = isObject(node) ? node.properties : undefined;
    const child = isObject(properties) && Object.hasOwn(properties, name) ? derefLocal(root, properties[name]) : undefined;
    parts.push(isObject(child) && typeof child.title === "string" && child.title !== "" ? child.title : name);
    node = isObject(child) && isObject(child.items) ? derefLocal(root, child.items) : child;
  }
  return parts.join(" / ");
}

// ---------------------------------------------------------------- loading and saving

/** Read a session record, its schema and the skeleton session. Throws unknown-session / unknown-schema. */
async function loadSession(/** @type {string} */ sessionId) {
  assertId(sessionId);
  const record = await store.readSession(sessionId); // StoreError "corrupt" is translated by `run`
  if (!record) throw new InterviewError("unknown-session", "unknown session");
  const loaded = await findSchema(record.schemaId);
  const session = sk.resume(record.session, loaded);
  return { record, loaded, session };
}

async function save(/** @type {any} */ record, /** @type {any} */ session) {
  const updated = { ...record, updatedAt: new Date().toISOString(), session: sk.serialize(session) };
  await store.writeSession(updated);
  return updated;
}

/**
 * Apply one change under the session lock: read, `apply`, `checkRecord`, write, plan.
 * `apply(session, loaded)` returns `{ session, result? }`; `result` keys come first in the answer.
 */
async function mutate(
  /** @type {string} */ sessionId,
  /** @type {(session: any, loaded: any) => { session: any, result?: object }} */ apply,
) {
  assertId(sessionId);
  return run(() =>
    withLock(sessionId, async () => {
      const { record, loaded, session } = await loadSession(sessionId);
      const { session: next, result } = apply(session, loaded);
      const checked = sk.checkRecord(next, loaded);
      await save(record, checked);
      return { ...result, plan: buildPlan(sessionId, checked, loaded) };
    }),
  );
}

// ---------------------------------------------------------------- plan

/** @returns {Plan} */
function buildPlan(/** @type {string} */ sessionId, /** @type {any} */ session, /** @type {any} */ loaded) {
  const plan = sk.next({ session, schema: loaded });
  if (plan.step === "approval") return { step: "approval", reviewRoute: reviewRoute(sessionId) };
  const infos = new Map(loaded.fields(session).map((/** @type {any} */ info) => [info.path, info]));
  return { step: "ask", questions: plan.questions.map((/** @type {any} */ q) => toQuestion(q, infos.get(q.path), session)) };
}

/** @returns {PlanQuestion} */
function toQuestion(/** @type {any} */ q, /** @type {any} */ info, /** @type {any} */ session) {
  const lang = q.language;
  const fallbackName = q.path.slice(q.path.lastIndexOf("/") + 1);
  /** @type {PlanQuestion} */
  const out = {
    path: q.path,
    kind: q.kind,
    text: pickLocalized(info?.hint.question, lang) ?? info?.title ?? info?.name ?? fallbackName,
  };
  if (typeof info?.title === "string") out.title = info.title;
  const examples = pickLocalized(info?.hint.examples, lang);
  if (Array.isArray(examples) && examples.length > 0) out.hint = examples.join("; ");

  if (q.kind === "confirm" && q.proposed) {
    out.proposed = { value: q.proposed.value, quote: q.proposed.source.quote, reason: q.proposed.reason };
    if (typeof q.proposed.assumption === "string") out.proposed.assumption = q.proposed.assumption;
  }
  if (q.kind === "resolve-conflict") {
    const state = session.fields[q.path];
    if (state?.status === "conflict") {
      out.conflict = {
        kept: { value: state.kept.value, quote: state.kept.source.quote },
        incoming: { value: state.incoming.value, quote: state.incoming.source.quote },
      };
    }
  }
  if (q.kind === "fix-invalid" && q.invalidBy) out.invalidBy = q.invalidBy;
  return out;
}

/** @param {string} sessionId @returns {Promise<Plan>} */
export function getPlan(sessionId) {
  return run(async () => {
    const { loaded, session } = await loadSession(sessionId);
    return buildPlan(sessionId, session, loaded);
  });
}

// ---------------------------------------------------------------- start

/** @param {unknown} lang */
function normalizeLang(lang) {
  if (typeof lang !== "string" || lang.length === 0 || lang.length > 35) throw badInput("lang must be a language tag");
  try {
    const [tag] = Intl.getCanonicalLocales(lang);
    if (tag) return tag;
  } catch {
    // fall through
  }
  throw badInput("lang must be a language tag");
}

/**
 * @param {{ schemaId: string, lang?: string, label?: string }} input
 * @returns {Promise<{ sessionId: string, plan: Plan }>}
 */
export function startInterview(input) {
  return run(async () => {
    if (!isObject(input)) throw badInput("input must be an object");
    const { schemaId, lang = "en", label } = input;
    const loaded = await findSchema(schemaId);
    const language = normalizeLang(lang);

    let cleanLabel = titleOfSchema(loaded, schemaId);
    if (label !== undefined) {
      if (typeof label !== "string") throw badInput("label must be a string");
      const trimmed = label.trim();
      if (trimmed.length > MAX_LABEL_CHARS) throw badInput(`label is longer than ${MAX_LABEL_CHARS} characters`);
      if (trimmed !== "") cleanLabel = trimmed;
    }

    /** @type {string | undefined} */
    let sessionId;
    for (let i = 0; i < 5 && sessionId === undefined; i++) {
      const candidate = store.newId();
      if ((await store.readSession(candidate)) === null) sessionId = candidate;
    }
    if (sessionId === undefined) throw new Error("could not allocate a session id");

    const session = sk.checkRecord(sk.createSession(loaded, { language }), loaded);
    const now = new Date().toISOString();
    await store.writeSession({
      id: sessionId,
      schemaId,
      label: cleanLabel,
      lang: language,
      createdAt: now,
      updatedAt: now,
      session: sk.serialize(session),
    });
    return { sessionId, plan: buildPlan(sessionId, session, loaded) };
  });
}

// ---------------------------------------------------------------- record a reply

/**
 * @param {unknown} input
 * @returns {{ reply: string, proposals: { path: string, value: unknown, quote: string, certain: boolean, correction: boolean }[] }}
 */
function parseRecordInput(input) {
  if (!isObject(input)) throw badInput("input must be an object");
  const { reply, proposals = [] } = input;
  if (typeof reply !== "string" || reply.trim() === "") throw badInput("reply must be the person's reply text");
  if (reply.length > MAX_REPLY_CHARS) throw badInput("reply is too long");
  if (!Array.isArray(proposals) || proposals.length > MAX_PROPOSALS) {
    throw badInput(`proposals must be a list of at most ${MAX_PROPOSALS} items`);
  }
  const parsed = proposals.map((p, i) => {
    if (!isObject(p)) throw badInput(`proposals[${i}] must be an object`);
    if (typeof p.path !== "string" || p.path === "") throw badInput(`proposals[${i}].path must be a string`);
    if (!Object.hasOwn(p, "value") || p.value === undefined) throw badInput(`proposals[${i}].value is required`);
    if (typeof p.quote !== "string") throw badInput(`proposals[${i}].quote must be a string`);
    for (const flag of ["inferred", "vague", "correction"]) {
      if (p[flag] !== undefined && typeof p[flag] !== "boolean") throw badInput(`proposals[${i}].${flag} must be true or false`);
    }
    return {
      path: p.path,
      value: p.value,
      quote: p.quote,
      certain: p.inferred !== true && p.vague !== true,
      correction: p.correction === true,
    };
  });
  return { reply, proposals: parsed };
}

/**
 * How to write a value for a string format, so the agent can convert what the person said
 * instead of asking again. A person says "Saturday December 12, 2026"; the field wants 2026-12-12.
 */
const FORMAT_NOTE = {
  date:
    'write the date as YYYY-MM-DD: convert what the person said ("Saturday December 12, 2026" is 2026-12-12) and keep their words as the quote; if they gave no year, set inferred to true so they confirm it',
  "date-time": "write the value as YYYY-MM-DDTHH:MM:SS with a time zone offset, such as 2026-12-12T09:00:00-05:00, and keep the person's words as the quote",
  email: "write the address as name@example.com, without spaces; if the person gave no complete address, ask for it",
};

/** The schema node of a field path, following properties, items and local $refs. Undefined when not found. */
function nodeAt(/** @type {any} */ root, /** @type {string} */ path) {
  const follow = (/** @type {any} */ n) => {
    for (let i = 0; i < 10 && n && typeof n.$ref === "string" && n.$ref.startsWith("#/"); i++) {
      n = n.$ref.slice(2).split("/").reduce((/** @type {any} */ o, /** @type {string} */ k) => o?.[k.replace(/~1/g, "/").replace(/~0/g, "~")], root);
    }
    return n;
  };
  let node = follow(root);
  for (const raw of path.split("/").slice(1)) {
    const seg = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    node = /^\d+$/.test(seg) && node?.items ? follow(node.items) : follow(node?.properties?.[seg]);
    if (!node) return undefined;
  }
  return node;
}

/** Keywords of the failing rules (no values) for the detail of an invalid-value rejection. */
function invalidDetail(/** @type {any} */ loaded, /** @type {string} */ path, /** @type {unknown} */ value) {
  const result = loaded.validateField(path, value);
  const keywords = result.ok ? [] : [...new Set(result.issues.map((/** @type {any} */ i) => i.keyword))];
  if (keywords.length === 0) return REJECTION_DETAIL["invalid-value"];
  let detail = `${REJECTION_DETAIL["invalid-value"]} (${keywords.join(", ")})`;
  if (keywords.includes("format")) {
    const format = nodeAt(loaded.schema, path)?.format;
    const note = typeof format === "string" ? FORMAT_NOTE[/** @type {keyof typeof FORMAT_NOTE} */ (format)] : undefined;
    if (typeof format === "string") detail += `; the field's format is ${format}`;
    if (note) detail += `: ${note}`;
  }
  if (keywords.includes("enum")) {
    const node = nodeAt(loaded.schema, path);
    const allowed = Array.isArray(node?.enum) ? node.enum : Array.isArray(node?.items?.enum) ? node.items.enum : undefined;
    if (allowed) {
      detail += `; allowed values: ${allowed.map((v) => JSON.stringify(v)).join(", ")}. Convert what the person said to these exact values (for example "Tuesday" is "tuesday") and record again with the same quote. Do not ask the person to say it again.`;
    }
  }
  return detail;
}

/**
 * Check and store the values the agent proposes from one reply. Each proposal runs through the
 * skeleton `checkProposal` (path, value, quote, conflict, vague). A value the person stated is
 * confirmed; an inferred or vague one stays proposed. A different value for a confirmed field
 * becomes a conflict, unless the proposal is marked `correction`: the person explicitly changed
 * their earlier answer in this reply ("make that 5"). A correction replaces the value. In code it
 * goes through the same conflict and is settled at once with the incoming side, and the accepted
 * entry carries `corrected: true` and the `replaced` value with its quote. A correction on an
 * empty or skipped field is a normal answer. A proposal for a field already in conflict is
 * rejected ("in-conflict"), correction or not. All other checks apply to corrections too.
 * A quote may come from this reply or from an earlier reply of the same session (a pasted note
 * answers fields the plan asks only later). The source then points to that earlier turn and the
 * accepted entry carries `fromEarlierReply: true`. Agent messages and labels are never searched.
 *
 * @param {string} sessionId
 * @param {{ reply: string, proposals: { path: string, value: unknown, quote: string, inferred?: boolean, vague?: boolean, correction?: boolean }[] }} input
 * @returns {Promise<{
 *   accepted: { path: string, status: "confirmed"|"proposed"|"unchanged", corrected?: true, replaced?: Quoted, fromEarlierReply?: true }[],
 *   rejected: { path: string, reason: string, detail: string, kept?: Quoted, incoming?: Quoted }[],
 *   conflicts: { path: string, kept: Quoted, incoming: Quoted }[],
 *   plan: Plan }>}
 */
export async function recordReply(sessionId, input) {
  assertId(sessionId);
  const { reply, proposals } = parseRecordInput(input);
  return mutate(sessionId, (before, loaded) => {
    const plan = sk.next({ session: before, schema: loaded });
    const asked = plan.step === "ask" ? plan.questions.map((/** @type {any} */ q) => q.path) : [];
    let session = sk.recordReply(sk.beginTurn(before, asked), reply);
    const turn = session.turns.length - 1;

    /** @type {{ path: string, status: string, corrected?: true, replaced?: Quoted, fromEarlierReply?: true }[]} */
    const accepted = [];
    /** @type {{ path: string, reason: string, detail: string, kept?: Quoted, incoming?: Quoted }[]} */
    const rejected = [];
    /** @type {{ path: string, kept: Quoted, incoming: Quoted }[]} */
    const conflicts = [];
    const reject = (
      /** @type {string} */ path,
      /** @type {string} */ reason,
      /** @type {string} */ detail,
      /** @type {{ kept?: Quoted, incoming?: Quoted }} */ extra = {},
    ) => {
      rejected.push({ path, reason, detail, ...extra });
    };

    for (const p of proposals) {
      const proposal = {
        path: p.path,
        value: p.value,
        quote: p.quote,
        origin: "reply",
        certainty: p.certain ? "stated" : "inferred",
      };
      let checked = sk.checkProposal(proposal, session, loaded, reply);
      let sourceTurn = turn;
      // The quote may come from an earlier reply of this session, such as a pasted voice note
      // that already held values the plan asks for only now. Same exact-substring check, newest first.
      if (!checked.ok && checked.rejection.reason === "quote-not-found") {
        for (let t = turn - 1; t >= 0; t--) {
          const earlier = session.turns[t]?.reply;
          if (typeof earlier !== "string") continue;
          const again = sk.checkProposal(proposal, session, loaded, earlier);
          if (again.ok) {
            checked = again;
            sourceTurn = t;
            break;
          }
        }
      }
      const fromEarlierReply = sourceTurn !== turn;
      if (!checked.ok) {
        const reason = checked.rejection.reason;
        const detail =
          reason === "invalid-value"
            ? invalidDetail(loaded, p.path, p.value)
            : (REJECTION_DETAIL[/** @type {keyof typeof REJECTION_DETAIL} */ (reason)] ?? "the proposal was rejected");
        reject(p.path, reason, detail);
        continue;
      }
      // A path can be valid for the schema but not exist yet, e.g. a tour item nobody added.
      if (!Object.hasOwn(session.fields, p.path)) {
        reject(p.path, "unknown-path", REJECTION_DETAIL["not-in-session"]);
        continue;
      }
      const state = session.fields[p.path];
      if (state.status === "conflict") {
        reject(p.path, "in-conflict", conflictDetail(p.path), {
          kept: { value: state.kept.value, quote: state.kept.source.quote },
          incoming: { value: state.incoming.value, quote: state.incoming.source.quote },
        });
        continue;
      }

      const source = { kind: "reply", turn: sourceTurn, quote: p.quote };
      // A correction that replaces a different earlier value (confirmed or proposed) says so.
      const replaced =
        p.correction &&
        (state.status === "confirmed" || state.status === "proposed") &&
        sk.checkConflict(proposal, { status: "confirmed", value: state.value }, {}).kind !== "unchanged"
          ? { value: state.value, quote: state.source.quote }
          : undefined;
      const accept = (/** @type {string} */ status) =>
        accepted.push({
          path: p.path,
          status,
          ...(replaced ? { corrected: /** @type {const} */ (true), replaced } : {}),
          ...(fromEarlierReply ? { fromEarlierReply: /** @type {const} */ (true) } : {}),
        });
      if (state.status === "confirmed") {
        const next = sk.answer(session, p.path, p.value, source);
        if (next === session) {
          accepted.push({ path: p.path, status: "unchanged", ...(fromEarlierReply ? { fromEarlierReply: /** @type {const} */ (true) } : {}) });
        } else if (!p.certain && (Object.hasOwn(session.invalid, p.path) || p.correction)) {
          // Replacing a confirmed value that was flagged invalid or that the person corrected,
          // but the new value is only inferred: it waits for the person's yes.
          session = sk.propose(sk.reopen(session, p.path), p.path, p.value, source, "inferred");
          accept("proposed");
        } else {
          session = next;
          const now = session.fields[p.path];
          if (now.status === "conflict" && p.correction) {
            // The person changed their own answer: take the new value, no question needed.
            session = sk.resolveConflict(session, p.path, "incoming");
            accept("confirmed");
          } else if (now.status === "conflict") {
            conflicts.push({
              path: p.path,
              kept: { value: now.kept.value, quote: now.kept.source.quote },
              incoming: { value: now.incoming.value, quote: now.incoming.source.quote },
            });
          } else {
            accept("confirmed");
          }
        }
      } else if (p.certain) {
        session = sk.answer(session, p.path, p.value, source);
        accept("confirmed");
      } else {
        const base = state.status === "skipped" ? sk.reopen(session, p.path) : session;
        session = sk.propose(base, p.path, p.value, source, "inferred");
        accept("proposed");
      }
    }

    return { session, result: { accepted, rejected, conflicts } };
  });
}

// ---------------------------------------------------------------- single-field actions

/** The person said yes to a proposed value. @param {string} sessionId @param {string} path */
export async function confirmField(sessionId, path) {
  assertPath(path);
  return mutate(sessionId, (session) => ({ session: sk.confirm(session, path) }));
}

/** The person declined to answer a field. @param {string} sessionId @param {string} path */
export async function skipField(sessionId, path) {
  assertPath(path);
  return mutate(sessionId, (session) => ({ session: sk.skip(session, path) }));
}

/** The person picked a side of a conflict. @param {string} sessionId @param {string} path @param {"kept"|"incoming"} choice */
export async function resolveConflict(sessionId, path, choice) {
  assertPath(path);
  if (choice !== "kept" && choice !== "incoming") throw badInput('choice must be "kept" or "incoming"');
  return mutate(sessionId, (session) => ({ session: sk.resolveConflict(session, path, choice) }));
}

/** Add one more item to an array of objects. @param {string} sessionId @param {string} arrayPath */
export async function addItem(sessionId, arrayPath) {
  assertPath(arrayPath);
  return mutate(sessionId, (session, loaded) => ({ session: sk.addItem(session, loaded, arrayPath) }));
}

// ---------------------------------------------------------------- status and detail

/** @returns {Status} */
function statusOf(/** @type {any} */ record, /** @type {any} */ session) {
  const counts = { confirmed: 0, proposed: 0, conflict: 0, skipped: 0, empty: 0 };
  for (const state of Object.values(session.fields)) counts[/** @type {any} */ (state).status]++;
  return {
    sessionId: record.id,
    schemaId: record.schemaId,
    label: record.label,
    lang: record.lang,
    step: session.step,
    counts,
    updatedAt: record.updatedAt,
  };
}

/** @param {string} sessionId @returns {Promise<Status>} */
export function getStatus(sessionId) {
  return run(async () => {
    const { record, session } = await loadSession(sessionId);
    return statusOf(record, session);
  });
}

/** @returns {Promise<Status[]>} Newest first. Sessions that cannot be loaded are left out. */
export function listSessions() {
  return run(async () => {
    const out = [];
    for (const meta of await store.listSessionFiles()) {
      try {
        const { record, session } = await loadSession(meta.id);
        out.push(statusOf(record, session));
      } catch (e) {
        const error = translate(e);
        if (error instanceof InterviewError) continue;
        throw error;
      }
    }
    return out;
  });
}

/**
 * Status plus every field with its state, and the summary with its hash once the step is approval
 * or approved.
 * @param {string} sessionId
 */
export function getDetail(sessionId) {
  return run(async () => {
    const { record, loaded, session } = await loadSession(sessionId);

    const fields = loaded.fields(session).map((/** @type {any} */ info) => {
      const state = session.fields[info.path];
      /** @type {Record<string, unknown>} */
      const field = {
        path: info.path,
        title: info.title ?? info.name,
        section: sectionOf(loaded, info.path),
        required: info.required,
        status: state.status,
      };
      if (state.status === "confirmed" || state.status === "proposed") {
        field.value = state.value;
        field.quote = state.source.quote;
      }
      if (state.status === "proposed" && typeof state.assumption === "string") field.assumption = state.assumption;
      if (state.status === "conflict") {
        field.conflict = {
          kept: { value: state.kept.value, quote: state.kept.source.quote },
          incoming: { value: state.incoming.value, quote: state.incoming.source.quote },
        };
      }
      if (Object.hasOwn(session.invalid, info.path)) field.invalid = session.invalid[info.path];
      return field;
    });

    /** @type {Record<string, unknown>} */
    const detail = { ...statusOf(record, session), fields };
    if (session.step === "approval" || session.step === "approved") {
      const built = sk.buildSummary(session, loaded);
      if (built.ok) detail.summary = { rows: built.summary.rows, hash: built.summary.hash };
    }
    if (session.step === "approved" && session.approval) {
      detail.approval = { hash: session.approval.hash, at: session.approval.at };
    }
    return detail;
  });
}

// ---------------------------------------------------------------- approve and export

/**
 * Approve the summary the person saw. Only the backend calls this. Throws not-ready unless the
 * step is approval, and hash-mismatch if the hash differs from the current summary hash.
 * @param {string} sessionId
 * @param {string} hash
 * @returns {Promise<Status>}
 */
export async function approve(sessionId, hash) {
  assertId(sessionId);
  if (typeof hash !== "string" || hash === "") throw badInput("hash must be the summary hash");
  return run(() =>
    withLock(sessionId, async () => {
      const { record, loaded, session } = await loadSession(sessionId);
      if (session.step !== "approval") throw new InterviewError("not-ready", "the summary is not ready for approval");
      const built = sk.buildSummary(session, loaded);
      if (!built.ok) throw new InterviewError("not-ready", "the summary is not ready for approval");
      if (built.summary.hash !== hash) {
        throw new InterviewError("hash-mismatch", "the hash does not match the current summary");
      }
      const approved = sk.approve(session, built.summary.hash);
      const saved = await save(record, approved);
      return statusOf(saved, approved);
    }),
  );
}

/**
 * The approved record as JSON or Markdown. Refused unless the session is approved and unchanged.
 * @param {string} sessionId
 * @param {"json"|"markdown"} format
 * @returns {Promise<{ filename: string, content: string }>}
 */
export async function exportSession(sessionId, format) {
  assertId(sessionId);
  if (format !== "json" && format !== "markdown") throw badInput('format must be "json" or "markdown"');
  return run(async () => {
    const { record, loaded, session } = await loadSession(sessionId);
    const content = format === "json" ? sk.toJson(session, loaded) : sk.toMarkdown(session, loaded);
    return { filename: `${record.schemaId}-${record.id}.${format === "json" ? "json" : "md"}`, content };
  });
}
