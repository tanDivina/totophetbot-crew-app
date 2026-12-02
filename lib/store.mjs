/**
 * Session storage: one JSON file per session in the data folder, shared by the MCP server and the
 * backend. Writes are atomic (temp file, fsync, rename). Session ids are validated before any file
 * access. Nothing here logs, and no error message carries file content.
 */

import { randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const APP_ID = "totophetbot-interviews";

const ID_PATTERN = /^[a-z0-9-]{8,64}$/;

/**
 * @typedef {object} SessionMeta
 * @property {string} id
 * @property {string} schemaId  Schema id as listed by the app (file name without `.json`).
 * @property {string} label
 * @property {string} lang
 * @property {string} createdAt  ISO timestamp.
 * @property {string} updatedAt  ISO timestamp.
 */

/**
 * @typedef {SessionMeta & { session: string }} SessionRecord
 * `session` is the skeleton `serialize(session)` string.
 */

export class StoreError extends Error {
  /**
   * @param {"bad-id"|"bad-record"|"corrupt"} code
   * @param {string} message  Never contains file content.
   */
  constructor(code, message) {
    super(message);
    this.name = "StoreError";
    this.code = code;
  }
}

/** The data folder: `TOTOPHETBOT_DATA`, else the app folder under `~/.kiro/crew/apps`. Read on every call. */
export function dataDir() {
  const fromEnv = process.env.TOTOPHETBOT_DATA;
  if (typeof fromEnv === "string" && fromEnv.trim() !== "") return path.resolve(fromEnv);
  return path.join(os.homedir(), ".kiro", "crew", "apps", APP_ID, "data");
}

const sessionsDir = () => path.join(dataDir(), "sessions");

/** @param {unknown} id */
export function isValidId(id) {
  return typeof id === "string" && ID_PATTERN.test(id);
}

/** A fresh session id: `s-` and 12 random hex characters. */
export function newId() {
  return `s-${randomBytes(6).toString("hex")}`;
}

/** @param {unknown} v */
function isObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * @param {unknown} v
 * @returns {v is SessionRecord}
 */
function hasRecordShape(v) {
  return (
    isObject(v) &&
    typeof v.id === "string" &&
    typeof v.schemaId === "string" &&
    typeof v.label === "string" &&
    typeof v.lang === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.updatedAt === "string" &&
    typeof v.session === "string"
  );
}

/**
 * Read one session record. Returns null when the id is not valid or the file does not exist.
 * Throws a StoreError with code "corrupt" when the file cannot be read as a record.
 * @param {string} id
 * @returns {Promise<SessionRecord | null>}
 */
export async function readSession(id) {
  if (!isValidId(id)) return null;
  let text;
  try {
    text = await readFile(path.join(sessionsDir(), `${id}.json`), "utf8");
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error)?.code === "ENOENT") return null;
    throw error;
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    // The parse error is dropped on purpose: it can quote file content.
    throw new StoreError("corrupt", "the session file is not valid JSON");
  }
  if (!hasRecordShape(raw) || raw.id !== id) {
    throw new StoreError("corrupt", "the session file is not a session record");
  }
  return raw;
}

/**
 * Write one session record atomically: temp file in the same folder, fsync, rename over the target.
 * @param {SessionRecord} record
 * @returns {Promise<SessionRecord>}
 */
export async function writeSession(record) {
  if (!hasRecordShape(record)) throw new StoreError("bad-record", "the session record is malformed");
  if (!isValidId(record.id)) throw new StoreError("bad-id", "invalid session id");

  const dir = sessionsDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const finalPath = path.join(dir, `${record.id}.json`);
  const tmpPath = path.join(dir, `.${record.id}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`);
  const data = `${JSON.stringify(record, null, 2)}\n`;

  /** @type {import("node:fs/promises").FileHandle | undefined} */
  let handle;
  try {
    handle = await open(tmpPath, "wx", 0o600);
    await handle.writeFile(data, "utf8");
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(tmpPath, finalPath);
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await rm(tmpPath, { force: true });
    throw error;
  }
  return record;
}

/**
 * Metadata of every readable session, newest `updatedAt` first (ties by id). Files that are not
 * session records (temp files, other names, damaged JSON) are skipped.
 * @returns {Promise<SessionMeta[]>}
 */
export async function listSessionFiles() {
  let names;
  try {
    names = await readdir(sessionsDir());
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error)?.code === "ENOENT") return [];
    throw error;
  }
  /** @type {SessionMeta[]} */
  const metas = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -".json".length);
    if (!isValidId(id)) continue;
    try {
      const record = await readSession(id);
      if (record) {
        metas.push({
          id: record.id,
          schemaId: record.schemaId,
          label: record.label,
          lang: record.lang,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        });
      }
    } catch (error) {
      if (error instanceof StoreError) continue;
      throw error;
    }
  }
  metas.sort((a, b) => {
    if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return metas;
}
