// HTTP backend for the dashboard page of the Tot op het Bot Interviews app.
//
// Plain node:http, no dependencies. It listens on 127.0.0.1 and serves the read and approve API
// that ui/ calls through the Kiro Crew gateway proxy (/apps/totophetbot-interviews/api/*).
// All interview logic lives in lib/interview.mjs; this file only does routing, input checks,
// the proxy signature check and the mapping from InterviewError codes to HTTP statuses.
//
// Privacy: answer text is never logged. Logs carry route-free event names and error codes only.

import http from "node:http";
import crypto from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const APP_NAME = "totophetbot-interviews";

/** The gateway forwards /apps/<name>/api/<rest> as /api/<rest>; the full form is accepted too. */
const APP_PREFIX = `/apps/${APP_NAME}`;

/** R6.3: session ids are checked against this before any file access. */
const SESSION_ID_RE = /^[a-z0-9-]{8,64}$/;

const EXPORT_FORMATS = new Set(["json", "markdown"]);
const MAX_BODY_BYTES = 64 * 1024;
/** After a body is over the limit it is still read and thrown away, up to this many bytes. */
const MAX_DRAIN_BYTES = 2 * 1024 * 1024;
const DEFAULT_PORT = 9100;

/** Proxy check constants, mirrored from kiro_crew/apps/proxy_auth.py. */
const PROXY_HEADER = "x-kirocrew-proxy";
const MAX_SKEW_SECONDS = 60;
const MAX_TS_DIGITS = 12;

/** HTTP status for each InterviewError code of the contract in design.md. */
const STATUS_BY_CODE = {
  "bad-input": 400,
  "unknown-schema": 404,
  "unknown-session": 404,
  "not-ready": 409,
  "hash-mismatch": 409,
  "not-approved": 409,
  "changed-since-approval": 409,
};

/**
 * Check the gateway signature, `X-KiroCrew-Proxy: <ts>:<hmac_sha256(secret, "<ts>:<method>:<target>:<sha256(body)>")>`.
 * `target` is the request-target as received (`req.url`, path and query, byte for byte).
 * Fails closed: missing secret, malformed header, stale timestamp (more than 60 s) or bad signature all give false.
 *
 * @param {string | undefined} headerValue
 * @param {{ method: string, target: string, body: Buffer, secret: string, now?: number }} input `now` is epoch seconds.
 * @returns {boolean}
 */
export function verifyProxyRequest(headerValue, { method, target, body, secret, now = Date.now() / 1000 }) {
  if (!secret || typeof headerValue !== "string") return false;
  const colon = headerValue.indexOf(":");
  if (colon < 1) return false;
  const ts = headerValue.slice(0, colon);
  const signature = headerValue.slice(colon + 1);
  if (!/^[0-9]+$/.test(ts) || ts.length > MAX_TS_DIGITS || signature.length === 0) return false;
  if (Math.abs(now - Number(ts)) > MAX_SKEW_SECONDS) return false;
  const bodyHash = crypto.createHash("sha256").update(body).digest("hex");
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${method}:${target}:${bodyHash}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * @param {import("node:http").ServerResponse} res
 * @param {number} status
 * @param {unknown} payload
 * @param {Record<string, string>} [headers]
 */
function sendJson(res, status, payload, headers = {}) {
  const data = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": data.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  res.end(data);
}

/** A failure the router answers with a fixed status. */
class HttpError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {Record<string, string>} [headers]
   */
  constructor(status, code, headers = {}) {
    super(code);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

/**
 * Read the request body. A body over `limit` is not kept: the rest is drained and `tooLarge` is set,
 * so the client still receives the 413 instead of a connection reset.
 *
 * @param {import("node:http").IncomingMessage} req
 * @param {number} limit
 * @returns {Promise<{ body: Buffer, tooLarge: boolean }>}
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        if (size > limit + MAX_DRAIN_BYTES) req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve({ body: tooLarge ? Buffer.alloc(0) : Buffer.concat(chunks), tooLarge }));
    req.on("error", reject);
    req.on("aborted", () => reject(new Error("aborted")));
  });
}

/**
 * Split a request-target into a normalized path (app prefix removed) and its query.
 * Done by hand: `new URL("//x/y", base)` would read the first segment as a host.
 *
 * @param {string} target
 */
function parseTarget(target) {
  if (!target.startsWith("/")) throw new HttpError(400, "bad-input");
  const q = target.indexOf("?");
  let pathname = q < 0 ? target : target.slice(0, q);
  const query = new URLSearchParams(q < 0 ? "" : target.slice(q + 1));
  if (pathname === APP_PREFIX || pathname.startsWith(`${APP_PREFIX}/`)) {
    pathname = pathname.slice(APP_PREFIX.length) || "/";
  }
  if (pathname.length > 1 && pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  return { segments: pathname.split("/").filter(Boolean), query };
}

/** @param {string} id */
function requireSessionId(id) {
  if (!SESSION_ID_RE.test(id)) throw new HttpError(400, "bad-input");
  return id;
}

/** @param {Buffer} body */
function parseJsonObject(body) {
  let value;
  try {
    value = JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "bad-input");
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "bad-input");
  return /** @type {Record<string, unknown>} */ (value);
}

/**
 * @param {unknown} err
 * @returns {{ status: number, code: string }}
 */
function describeError(err) {
  if (err instanceof HttpError) return { status: err.status, code: err.code };
  const code = err && typeof err === "object" && "code" in err ? /** @type {{ code: unknown }} */ (err).code : undefined;
  if (typeof code === "string" && Object.hasOwn(STATUS_BY_CODE, code)) {
    return { status: STATUS_BY_CODE[/** @type {keyof typeof STATUS_BY_CODE} */ (code)], code };
  }
  return { status: 500, code: "internal" };
}

/**
 * Build the backend server. It is returned not listening, so tests choose the port.
 *
 * @param {object} [options]
 * @param {object} [options.interview] Replacement for lib/interview.mjs (tests). Loaded lazily when omitted.
 * @param {string} [options.secret] Proxy secret; defaults to env KIROCREW_PROXY_SECRET. Empty means no proxy check.
 * @param {(line: string) => void} [options.log] Receives event names and error codes only, never answer text.
 * @param {() => number} [options.now] Clock in epoch seconds (tests).
 * @param {number} [options.maxBodyBytes]
 * @returns {Promise<import("node:http").Server>}
 */
export async function createBackend(options = {}) {
  const secret = options.secret ?? process.env.KIROCREW_PROXY_SECRET ?? "";
  const log = options.log ?? ((line) => process.stderr.write(`[${APP_NAME}] ${line}\n`));
  const now = options.now ?? (() => Date.now() / 1000);
  const maxBodyBytes = options.maxBodyBytes ?? MAX_BODY_BYTES;
  const interview = options.interview ?? (await import("../lib/interview.mjs"));

  /**
   * @param {import("node:http").IncomingMessage} req
   * @param {import("node:http").ServerResponse} res
   */
  async function handle(req, res) {
    const method = req.method ?? "GET";
    const target = req.url ?? "/";
    const { body, tooLarge } = await readBody(req, maxBodyBytes);
    if (tooLarge) throw new HttpError(413, "too-large", { connection: "close" });

    const { segments, query } = parseTarget(target);

    // The gateway's own health probe is unsigned, so /health stays open.
    if (segments.length === 1 && segments[0] === "health") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed", { allow: "GET" });
      return sendJson(res, 200, { status: "ok", app: APP_NAME });
    }

    if (secret) {
      const header = req.headers[PROXY_HEADER];
      if (!verifyProxyRequest(typeof header === "string" ? header : undefined, { method, target, body, secret, now: now() })) {
        log("proxy-auth-failed");
        throw new HttpError(401, "unauthorized");
      }
    }

    if (segments[0] !== "api") throw new HttpError(404, "not-found");
    const [, resource, id, action] = segments;

    if (segments.length === 2 && resource === "schemas") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed", { allow: "GET" });
      return sendJson(res, 200, { schemas: await interview.listSchemas() });
    }

    if (segments.length === 2 && resource === "sessions") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed", { allow: "GET" });
      return sendJson(res, 200, { sessions: await interview.listSessions() });
    }

    if (resource === "sessions" && segments.length === 3) {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed", { allow: "GET" });
      return sendJson(res, 200, await interview.getDetail(requireSessionId(id)));
    }

    if (resource === "sessions" && segments.length === 4 && action === "approve") {
      if (method !== "POST") throw new HttpError(405, "method-not-allowed", { allow: "POST" });
      const sessionId = requireSessionId(id);
      const { hash } = parseJsonObject(body);
      if (typeof hash !== "string" || hash.length === 0 || hash.length > 128) throw new HttpError(400, "bad-input");
      return sendJson(res, 200, await interview.approve(sessionId, hash));
    }

    if (resource === "sessions" && segments.length === 4 && action === "export") {
      if (method !== "GET") throw new HttpError(405, "method-not-allowed", { allow: "GET" });
      const sessionId = requireSessionId(id);
      const format = query.get("format") ?? "";
      if (!EXPORT_FORMATS.has(format)) throw new HttpError(400, "bad-input");
      const { filename, content } = await interview.exportSession(sessionId, format);
      return sendJson(res, 200, { filename, content, format });
    }

    throw new HttpError(404, "not-found");
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const { status, code } = describeError(err);
      // Only the error class and code are logged: messages can quote data.
      if (status === 500) log(`error ${err instanceof Error ? err.name : "unknown"}`);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendJson(res, status, { error: code }, err instanceof HttpError ? err.headers : {});
    });
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  return server;
}

/** Start from the environment: PORT (set by the gateway for `port: "auto"`), loopback only. */
async function main() {
  const raw = process.env.PORT;
  const port = raw === undefined || raw === "" ? DEFAULT_PORT : Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    process.stderr.write(`[${APP_NAME}] invalid PORT\n`);
    process.exit(1);
  }
  if (!process.env.KIROCREW_PROXY_SECRET) {
    process.stderr.write(`[${APP_NAME}] KIROCREW_PROXY_SECRET is not set, requests are not signature checked\n`);
  }
  const server = await createBackend();
  server.on("error", (err) => {
    process.stderr.write(`[${APP_NAME}] server error ${/** @type {NodeJS.ErrnoException} */ (err).code ?? err.name}\n`);
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => {
    const address = /** @type {import("node:net").AddressInfo} */ (server.address());
    process.stderr.write(`[${APP_NAME}] backend listening on 127.0.0.1:${address.port}\n`);
  });
  const stop = () => {
    server.close(() => process.exit(0));
    server.closeAllConnections?.();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

/** True when this file is the entry point (also through a symlink), false when imported by a test. */
function isEntryPoint() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  main().catch((err) => {
    process.stderr.write(`[${APP_NAME}] failed to start ${err instanceof Error ? err.name : "error"}\n`);
    process.exit(1);
  });
}
