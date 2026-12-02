// Tests for backend/server.mjs: routes, id checks, error mapping, export, approve and the proxy signature.
//
// Most tests inject a small fake of lib/interview.mjs so they check the backend on its own. One test
// at the end runs against the real library with a temp data folder.

import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Set before anything imports lib/store.mjs, so the real library never touches the person's data folder.
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "tb-backend-test-"));
process.env.TOTOPHETBOT_DATA = DATA_DIR;
after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

const { createBackend, verifyProxyRequest } = await import("../backend/server.mjs");

const SECRET_TEXT = "SECRET-ANSWER-TEXT-do-not-log";
const HASH = "a".repeat(64);
const ID_APPROVAL = "s-approval0001";
const ID_ASKING = "s-asking000002";
const ID_APPROVED = "s-approved00003";

// ---------- helpers ----------

function interviewError(code) {
  return Object.assign(new Error(`${code} (short message)`), { name: "InterviewError", code });
}

/** An in-memory stand-in for lib/interview.mjs with the same function names and result shapes. */
function makeFakeInterview() {
  const calls = [];
  const sessions = new Map([
    [ID_APPROVAL, { step: "approval", changed: false }],
    [ID_ASKING, { step: "interviewing", changed: false }],
    [ID_APPROVED, { step: "approved", changed: false }],
  ]);
  const need = (id) => {
    const s = sessions.get(id);
    if (!s) throw interviewError("unknown-session");
    return s;
  };
  const status = (id) => ({
    sessionId: id,
    schemaId: "tour-onboarding",
    label: `Label ${id}`,
    lang: "en",
    step: need(id).step,
    counts: { confirmed: 2, proposed: 0, conflict: 0, skipped: 1, empty: 0 },
    updatedAt: "2026-12-01T12:00:00.000Z",
  });
  const api = {
    async listSchemas() {
      calls.push("listSchemas");
      return [{ id: "tour-onboarding", title: "Tour onboarding", languages: ["en"], fieldCount: 3, source: "bundled" }];
    },
    async listSessions() {
      calls.push("listSessions");
      return [...sessions.keys()].map(status);
    },
    async getDetail(id) {
      calls.push(`getDetail ${id}`);
      const s = need(id);
      const detail = {
        ...status(id),
        fields: [{ path: "name", title: "Name", section: "Basics", status: "confirmed", value: SECRET_TEXT, quote: SECRET_TEXT }],
      };
      if (s.step !== "interviewing") detail.summary = { rows: [{ path: "name", label: "Name", status: "confirmed", value: SECRET_TEXT }], hash: HASH };
      return detail;
    },
    async approve(id, hash) {
      calls.push(`approve ${id}`);
      const s = need(id);
      if (s.step !== "approval") throw interviewError("not-ready");
      if (hash !== HASH) throw interviewError("hash-mismatch");
      s.step = "approved";
      return status(id);
    },
    async exportSession(id, format) {
      calls.push(`exportSession ${id} ${format}`);
      const s = need(id);
      if (s.step !== "approved") throw interviewError("not-approved");
      if (s.changed) throw interviewError("changed-since-approval");
      return format === "json"
        ? { filename: `${id}.json`, content: '{"name":"x"}' }
        : { filename: `${id}.md`, content: "# Name\n\nx\n" };
    },
  };
  return { api, calls, sessions };
}

async function start(options = {}) {
  // secret "" by default, so a KIROCREW_PROXY_SECRET in the environment of whoever runs the tests cannot interfere.
  const server = await createBackend({ log: () => {}, secret: "", ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  return {
    port,
    request: (req) => request(port, req),
    close: () => new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    }),
  };
}

/** One request with a fresh connection. Resolves `{ status, headers, text, json }`. */
function request(port, { method = "GET", path: target = "/", body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: target,
        agent: false,
        headers: {
          connection: "close",
          ...(payload ? { "content-length": payload.length, "content-type": "application/json" } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json;
          try {
            json = JSON.parse(text);
          } catch {
            json = undefined;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/** The gateway's signature header, built the way kiro_crew/apps/routes_proxy.py builds it. */
function proxyHeader(secret, method, target, body = "", ts = Math.floor(Date.now() / 1000)) {
  const bodyHash = crypto.createHash("sha256").update(Buffer.from(body)).digest("hex");
  const sig = crypto.createHmac("sha256", secret).update(`${ts}:${method}:${target}:${bodyHash}`).digest("hex");
  return { "x-kirocrew-proxy": `${ts}:${sig}` };
}

// ---------- routes ----------

test("GET /health answers without a signature, with and without the app prefix", async () => {
  const srv = await start({ interview: makeFakeInterview().api, secret: "s3cret" });
  try {
    for (const p of ["/health", "/apps/totophetbot-interviews/health"]) {
      const res = await srv.request({ path: p });
      assert.equal(res.status, 200);
      assert.deepEqual(res.json, { status: "ok", app: "totophetbot-interviews" });
      assert.equal(res.headers["cache-control"], "no-store");
    }
  } finally {
    await srv.close();
  }
});

test("lists sessions and schemas", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const sessions = await srv.request({ path: "/api/sessions" });
    assert.equal(sessions.status, 200);
    assert.deepEqual(sessions.json.sessions.map((s) => s.sessionId), [ID_APPROVAL, ID_ASKING, ID_APPROVED]);
    assert.deepEqual(sessions.json.sessions[0].counts, { confirmed: 2, proposed: 0, conflict: 0, skipped: 1, empty: 0 });

    const schemas = await srv.request({ path: "/api/schemas" });
    assert.equal(schemas.status, 200);
    assert.equal(schemas.json.schemas[0].id, "tour-onboarding");
  } finally {
    await srv.close();
  }
});

test("accepts both the stripped and the full app prefix", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const stripped = await srv.request({ path: "/api/sessions" });
    const full = await srv.request({ path: "/apps/totophetbot-interviews/api/sessions" });
    assert.equal(stripped.status, 200);
    assert.deepEqual(full.json, stripped.json);
    const detail = await srv.request({ path: `/apps/totophetbot-interviews/api/sessions/${ID_APPROVAL}` });
    assert.equal(detail.status, 200);
  } finally {
    await srv.close();
  }
});

test("session detail has fields, and a summary only from the approval step on", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const asking = await srv.request({ path: `/api/sessions/${ID_ASKING}` });
    assert.equal(asking.status, 200);
    assert.equal(asking.json.fields.length, 1);
    assert.equal(asking.json.summary, undefined);

    const approval = await srv.request({ path: `/api/sessions/${ID_APPROVAL}` });
    assert.equal(approval.json.summary.hash, HASH);
  } finally {
    await srv.close();
  }
});

test("unknown session gives 404 with the error code", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const res = await srv.request({ path: "/api/sessions/s-doesnotexist" });
    assert.equal(res.status, 404);
    assert.deepEqual(res.json, { error: "unknown-session" });
  } finally {
    await srv.close();
  }
});

test("unknown routes give 404 and wrong methods give 405", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    assert.equal((await srv.request({ path: "/nope" })).status, 404);
    assert.equal((await srv.request({ path: "/api/other" })).status, 404);
    assert.equal((await srv.request({ path: `/api/sessions/${ID_APPROVAL}/other` })).status, 404);

    const post = await srv.request({ method: "POST", path: "/api/sessions", body: {} });
    assert.equal(post.status, 405);
    assert.equal(post.headers.allow, "GET");
    assert.deepEqual(post.json, { error: "method-not-allowed" });

    const get = await srv.request({ path: `/api/sessions/${ID_APPROVAL}/approve` });
    assert.equal(get.status, 405);
    assert.equal(get.headers.allow, "POST");

    const del = await srv.request({ method: "DELETE", path: `/api/sessions/${ID_APPROVAL}` });
    assert.equal(del.status, 405);
  } finally {
    await srv.close();
  }
});

// ---------- session id checks ----------

test("a bad session id gives 400 before the library is called", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    const bad = [
      "UPPERCASE-ID-1",
      "short",
      "a".repeat(65),
      "..",
      "%2e%2e%2fetc",
      "has_underscore1",
      "has.dot.in.it1",
      "s-approval0001%00",
    ];
    for (const id of bad) {
      for (const [method, suffix, body] of [
        ["GET", "", undefined],
        ["GET", "/export?format=json", undefined],
        ["POST", "/approve", { hash: HASH }],
      ]) {
        const res = await srv.request({ method, path: `/api/sessions/${id}${suffix}`, body });
        assert.equal(res.status, 400, `${method} ${id}${suffix}`);
        assert.deepEqual(res.json, { error: "bad-input" });
      }
    }
    assert.deepEqual(fake.calls, []);
  } finally {
    await srv.close();
  }
});

test("a session id at the length limits is accepted", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    const min = await srv.request({ path: "/api/sessions/abcd1234" });
    const max = await srv.request({ path: `/api/sessions/${"a".repeat(64)}` });
    assert.equal(min.status, 404);
    assert.equal(max.status, 404);
    assert.deepEqual(fake.calls, [`getDetail abcd1234`, `getDetail ${"a".repeat(64)}`]);
  } finally {
    await srv.close();
  }
});

// ---------- approve ----------

test("approve with the right hash approves the session", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    const res = await srv.request({ method: "POST", path: `/api/sessions/${ID_APPROVAL}/approve`, body: { hash: HASH } });
    assert.equal(res.status, 200);
    assert.equal(res.json.sessionId, ID_APPROVAL);
    assert.equal(res.json.step, "approved");
  } finally {
    await srv.close();
  }
});

test("approve with a wrong hash gives 409 hash-mismatch and approves nothing", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    const res = await srv.request({ method: "POST", path: `/api/sessions/${ID_APPROVAL}/approve`, body: { hash: "b".repeat(64) } });
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: "hash-mismatch" });
    assert.equal(fake.sessions.get(ID_APPROVAL).step, "approval");
  } finally {
    await srv.close();
  }
});

test("approve before the approval step gives 409 not-ready", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const res = await srv.request({ method: "POST", path: `/api/sessions/${ID_ASKING}/approve`, body: { hash: HASH } });
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: "not-ready" });
  } finally {
    await srv.close();
  }
});

test("approve rejects a body that is not a JSON object with a string hash", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    const p = `/api/sessions/${ID_APPROVAL}/approve`;
    const cases = [
      "not json",
      "",
      "[]",
      "null",
      JSON.stringify({}),
      JSON.stringify({ hash: 5 }),
      JSON.stringify({ hash: "" }),
      JSON.stringify({ hash: "x".repeat(129) }),
    ];
    for (const body of cases) {
      const res = await srv.request({ method: "POST", path: p, body });
      assert.equal(res.status, 400, body.slice(0, 20));
      assert.deepEqual(res.json, { error: "bad-input" });
    }
    assert.deepEqual(fake.calls, []);
  } finally {
    await srv.close();
  }
});

test("a body over the limit gives 413", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api, maxBodyBytes: 1024 });
  try {
    const res = await srv.request({
      method: "POST",
      path: `/api/sessions/${ID_APPROVAL}/approve`,
      body: JSON.stringify({ hash: HASH, pad: "x".repeat(5000) }),
    });
    assert.equal(res.status, 413);
    assert.deepEqual(res.json, { error: "too-large" });
    assert.deepEqual(fake.calls, []);
  } finally {
    await srv.close();
  }
});

// ---------- export ----------

test("export is refused before approval", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const res = await srv.request({ path: `/api/sessions/${ID_APPROVAL}/export?format=json` });
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: "not-approved" });
  } finally {
    await srv.close();
  }
});

test("export after approval returns the file as JSON for both formats", async () => {
  const srv = await start({ interview: makeFakeInterview().api });
  try {
    const json = await srv.request({ path: `/api/sessions/${ID_APPROVED}/export?format=json` });
    assert.equal(json.status, 200);
    assert.deepEqual(json.json, { filename: `${ID_APPROVED}.json`, content: '{"name":"x"}', format: "json" });

    const md = await srv.request({ path: `/api/sessions/${ID_APPROVED}/export?format=markdown` });
    assert.equal(md.status, 200);
    assert.deepEqual(md.json, { filename: `${ID_APPROVED}.md`, content: "# Name\n\nx\n", format: "markdown" });
  } finally {
    await srv.close();
  }
});

test("export of an approved session that changed afterwards gives 409 changed-since-approval", async () => {
  const fake = makeFakeInterview();
  fake.sessions.get(ID_APPROVED).changed = true;
  const srv = await start({ interview: fake.api });
  try {
    const res = await srv.request({ path: `/api/sessions/${ID_APPROVED}/export?format=json` });
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: "changed-since-approval" });
  } finally {
    await srv.close();
  }
});

test("export needs a known format", async () => {
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api });
  try {
    for (const q of ["", "?format=", "?format=pdf", "?format=JSON", "?format=json,markdown", "?other=json"]) {
      const res = await srv.request({ path: `/api/sessions/${ID_APPROVED}/export${q}` });
      assert.equal(res.status, 400, q);
      assert.deepEqual(res.json, { error: "bad-input" });
    }
    assert.deepEqual(fake.calls, []);
  } finally {
    await srv.close();
  }
});

// ---------- proxy signature ----------

test("without a secret there is no signature check", async () => {
  const srv = await start({ interview: makeFakeInterview().api, secret: "" });
  try {
    assert.equal((await srv.request({ path: "/api/sessions" })).status, 200);
  } finally {
    await srv.close();
  }
});

test("with a secret, unsigned and badly signed requests get 401", async () => {
  const secret = "per-app-secret";
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api, secret });
  try {
    const target = "/api/sessions";
    const now = Math.floor(Date.now() / 1000);
    const good = proxyHeader(secret, "GET", target);
    const [ts, sig] = good["x-kirocrew-proxy"].split(":");

    const bad = {
      "no header": {},
      "empty header": { "x-kirocrew-proxy": "" },
      "no colon": { "x-kirocrew-proxy": ts },
      "empty signature": { "x-kirocrew-proxy": `${ts}:` },
      "wrong secret": proxyHeader("other-secret", "GET", target),
      "signed for another path": proxyHeader(secret, "GET", "/api/schemas"),
      "signed for another method": proxyHeader(secret, "POST", target),
      "tampered signature": { "x-kirocrew-proxy": `${ts}:${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}` },
      "short signature": { "x-kirocrew-proxy": `${ts}:${sig.slice(0, 10)}` },
      // Well outside the 60 s window, so the second lost to rounding or a slow machine cannot matter.
      "stale timestamp": proxyHeader(secret, "GET", target, "", now - 120),
      "future timestamp": proxyHeader(secret, "GET", target, "", now + 120),
      "non digit timestamp": { "x-kirocrew-proxy": `12ab:${sig}` },
      "negative timestamp": { "x-kirocrew-proxy": `-${ts}:${sig}` },
      "huge timestamp": { "x-kirocrew-proxy": `${"9".repeat(40)}:${sig}` },
    };
    for (const [name, headers] of Object.entries(bad)) {
      const res = await srv.request({ path: target, headers });
      assert.equal(res.status, 401, name);
      assert.deepEqual(res.json, { error: "unauthorized" }, name);
    }
    assert.deepEqual(fake.calls, []);

    const ok = await srv.request({ path: target, headers: good });
    assert.equal(ok.status, 200);
  } finally {
    await srv.close();
  }
});

test("the signature covers the query string and the app prefix as received", async () => {
  const secret = "per-app-secret";
  const srv = await start({ interview: makeFakeInterview().api, secret });
  try {
    const exportTarget = `/api/sessions/${ID_APPROVED}/export?format=json`;
    const ok = await srv.request({ path: exportTarget, headers: proxyHeader(secret, "GET", exportTarget) });
    assert.equal(ok.status, 200);

    const swapped = await srv.request({
      path: `/api/sessions/${ID_APPROVED}/export?format=markdown`,
      headers: proxyHeader(secret, "GET", exportTarget),
    });
    assert.equal(swapped.status, 401);

    const full = `/apps/totophetbot-interviews/api/sessions`;
    const withPrefix = await srv.request({ path: full, headers: proxyHeader(secret, "GET", full) });
    assert.equal(withPrefix.status, 200);
  } finally {
    await srv.close();
  }
});

test("the signature covers the body, so approve cannot be replayed with another hash", async () => {
  const secret = "per-app-secret";
  const fake = makeFakeInterview();
  const srv = await start({ interview: fake.api, secret });
  try {
    const target = `/api/sessions/${ID_APPROVAL}/approve`;
    const signedBody = JSON.stringify({ hash: "b".repeat(64) });
    const tampered = await srv.request({
      method: "POST",
      path: target,
      body: JSON.stringify({ hash: HASH }),
      headers: proxyHeader(secret, "POST", target, signedBody),
    });
    assert.equal(tampered.status, 401);
    assert.equal(fake.sessions.get(ID_APPROVAL).step, "approval");

    const goodBody = JSON.stringify({ hash: HASH });
    const ok = await srv.request({ method: "POST", path: target, body: goodBody, headers: proxyHeader(secret, "POST", target, goodBody) });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.step, "approved");
  } finally {
    await srv.close();
  }
});

test("with a secret, /health stays open but unknown routes need a signature first", async () => {
  const secret = "per-app-secret";
  const srv = await start({ interview: makeFakeInterview().api, secret });
  try {
    assert.equal((await srv.request({ path: "/health" })).status, 200);
    assert.equal((await srv.request({ path: "/nope" })).status, 401);
    const signed = await srv.request({ path: "/nope", headers: proxyHeader(secret, "GET", "/nope") });
    assert.equal(signed.status, 404);
  } finally {
    await srv.close();
  }
});

test("verifyProxyRequest follows the gateway scheme", () => {
  const secret = "k";
  const target = "/api/x?y=1";
  const body = Buffer.from('{"a":1}');
  const ts = 1_800_000_000;
  const bodyHash = crypto.createHash("sha256").update(body).digest("hex");
  const sig = crypto.createHmac("sha256", secret).update(`${ts}:POST:${target}:${bodyHash}`).digest("hex");
  const header = `${ts}:${sig}`;
  const input = { method: "POST", target, body, secret, now: ts };

  assert.equal(verifyProxyRequest(header, input), true);
  assert.equal(verifyProxyRequest(header, { ...input, now: ts + 60 }), true);
  assert.equal(verifyProxyRequest(header, { ...input, now: ts - 60 }), true);
  assert.equal(verifyProxyRequest(header, { ...input, now: ts + 61 }), false);
  assert.equal(verifyProxyRequest(header, { ...input, secret: "" }), false);
  assert.equal(verifyProxyRequest(undefined, input), false);
  assert.equal(verifyProxyRequest(header, { ...input, body: Buffer.from("{}") }), false);
  assert.equal(verifyProxyRequest(header, { ...input, method: "GET" }), false);
  // An empty body hashes as sha256 of zero bytes, as in the gateway.
  const emptyHash = crypto.createHash("sha256").update("").digest("hex");
  const emptySig = crypto.createHmac("sha256", secret).update(`${ts}:GET:/x:${emptyHash}`).digest("hex");
  assert.equal(verifyProxyRequest(`${ts}:${emptySig}`, { method: "GET", target: "/x", body: Buffer.alloc(0), secret, now: ts }), true);
});

// ---------- privacy ----------

test("an internal failure gives 500 internal and neither the response nor the log carries the message", async () => {
  const lines = [];
  const api = {
    ...makeFakeInterview().api,
    async getDetail() {
      throw new Error(`could not parse: ${SECRET_TEXT}`);
    },
  };
  const srv = await start({ interview: api, log: (line) => lines.push(line) });
  try {
    const res = await srv.request({ path: `/api/sessions/${ID_APPROVAL}` });
    assert.equal(res.status, 500);
    assert.deepEqual(res.json, { error: "internal" });
    assert.ok(!res.text.includes(SECRET_TEXT));
    assert.ok(lines.length > 0);
    assert.ok(lines.every((line) => !line.includes(SECRET_TEXT)), lines.join("\n"));
  } finally {
    await srv.close();
  }
});

test("a library error with an unknown code is not passed on", async () => {
  const api = {
    ...makeFakeInterview().api,
    async getDetail() {
      throw Object.assign(new Error("boom"), { code: "ENOENT" });
    },
  };
  const srv = await start({ interview: api });
  try {
    const res = await srv.request({ path: `/api/sessions/${ID_APPROVAL}` });
    assert.equal(res.status, 500);
    assert.deepEqual(res.json, { error: "internal" });
  } finally {
    await srv.close();
  }
});

test("successful requests write no answer text to the log", async () => {
  const lines = [];
  const secret = "per-app-secret";
  const srv = await start({ interview: makeFakeInterview().api, secret, log: (line) => lines.push(line) });
  try {
    const target = `/api/sessions/${ID_APPROVAL}`;
    const res = await srv.request({ path: target, headers: proxyHeader(secret, "GET", target) });
    assert.equal(res.status, 200);
    assert.ok(res.text.includes(SECRET_TEXT), "the page needs the values, so the response carries them");
    await srv.request({ path: target });
    assert.ok(lines.every((line) => !line.includes(SECRET_TEXT)));
  } finally {
    await srv.close();
  }
});

// ---------- the real library ----------

test("works against the real interview library", async () => {
  const lib = await import("../lib/interview.mjs");
  const started = await lib.startInterview({ schemaId: "tour-onboarding", lang: "en", label: "Backend test" });
  const id = started.sessionId;
  const srv = await start({ secret: "" });
  try {
    const schemas = await srv.request({ path: "/api/schemas" });
    assert.equal(schemas.status, 200);
    assert.ok(schemas.json.schemas.some((s) => s.id === "tour-onboarding"));

    const list = await srv.request({ path: "/api/sessions" });
    assert.equal(list.status, 200);
    const mine = list.json.sessions.find((s) => s.sessionId === id);
    assert.ok(mine, "the new session is listed");
    assert.equal(mine.schemaId, "tour-onboarding");
    assert.equal(mine.label, "Backend test");

    const detail = await srv.request({ path: `/api/sessions/${id}` });
    assert.equal(detail.status, 200);
    assert.equal(detail.json.sessionId, id);
    assert.ok(Array.isArray(detail.json.fields));
    assert.equal(detail.json.summary, undefined, "no summary before the approval step");

    const approve = await srv.request({ method: "POST", path: `/api/sessions/${id}/approve`, body: { hash: HASH } });
    assert.equal(approve.status, 409);
    assert.deepEqual(approve.json, { error: "not-ready" });

    const exported = await srv.request({ path: `/api/sessions/${id}/export?format=json` });
    assert.equal(exported.status, 409);
    assert.deepEqual(exported.json, { error: "not-approved" });

    const unknown = await srv.request({ path: "/api/sessions/s-0123456789ab" });
    assert.equal(unknown.status, 404);
    assert.deepEqual(unknown.json, { error: "unknown-session" });
  } finally {
    await srv.close();
  }
});
