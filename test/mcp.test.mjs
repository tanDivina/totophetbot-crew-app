import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = join(ROOT, "mcp", "server.mjs");

const EXPECTED_TOOLS = [
  "interview_add_item",
  "interview_confirm",
  "interview_export",
  "interview_list_schemas",
  "interview_list_sessions",
  "interview_next",
  "interview_record",
  "interview_resolve_conflict",
  "interview_skip",
  "interview_start",
  "interview_status",
];

/** Minimal line-based JSON-RPC client over the spawned server. */
function startClient(dataDir) {
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, TOTOPHETBOT_DATA: dataDir },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const waiting = new Map();
  const lines = [];
  let nextId = 1;
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    lines.push(msg);
    const w = waiting.get(msg.id);
    if (w) {
      waiting.delete(msg.id);
      w(msg);
    }
  });
  const client = {
    lines,
    get stderr() {
      return stderr;
    },
    notify(method, params) {
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
    },
    raw(text) {
      child.stdin.write(`${text}\n`);
    },
    request(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 10000);
        waiting.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
        child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
      });
    },
    async call(name, args) {
      const res = await client.request("tools/call", { name, arguments: args });
      assert.ok(res.result, `expected a result for ${name}, got ${JSON.stringify(res.error)}`);
      const text = res.result.content[0].text;
      return { isError: res.result.isError === true, body: JSON.parse(text), content: res.result.content };
    },
    async close() {
      child.stdin.end();
      await new Promise((resolve) => child.on("close", resolve));
    },
  };
  return client;
}

let dataDir;
let client;

before(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "totophetbot-mcp-"));
  client = startClient(dataDir);
  await client.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  client.notify("notifications/initialized");
});

after(async () => {
  await client.close();
  rmSync(dataDir, { recursive: true, force: true });
});

test("initialize echoes a supported protocol version and falls back otherwise", async () => {
  const other = startClient(dataDir);
  try {
    const old = await other.request("initialize", { protocolVersion: "2024-11-05" });
    assert.equal(old.result.protocolVersion, "2024-11-05");
    assert.equal(old.result.serverInfo.name, "totophetbot-interviews");
    assert.ok(old.result.capabilities.tools);
    const odd = await other.request("initialize", { protocolVersion: "1999-01-01" });
    assert.equal(odd.result.protocolVersion, "2025-06-18");
    const none = await other.request("initialize", {});
    assert.equal(none.result.protocolVersion, "2025-06-18");
  } finally {
    await other.close();
  }
});

test("notifications get no response, ping and unknown methods behave", async () => {
  const before = client.lines.length;
  client.notify("notifications/initialized");
  client.notify("notifications/cancelled", { requestId: 99 });
  const ping = await client.request("ping");
  assert.deepEqual(ping.result, {});
  assert.equal(client.lines.length, before + 1, "only the ping was answered");
  const unknown = await client.request("nope/nothing");
  assert.equal(unknown.error.code, -32601);
});

test("malformed JSON gets a parse error and the server keeps running", async () => {
  client.raw("{not json");
  const deadline = Date.now() + 5000;
  while (!client.lines.some((m) => m.error && m.error.code === -32700) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 20));
  }
  const parseError = client.lines.find((m) => m.error && m.error.code === -32700);
  assert.ok(parseError);
  assert.equal(parseError.id, null);
  const ping = await client.request("ping");
  assert.deepEqual(ping.result, {});
});

test("tools/list exposes the interview tools, no approve tool, strict flat schemas", async () => {
  const res = await client.request("tools/list");
  const tools = res.result.tools;
  assert.deepEqual(tools.map((t) => t.name).sort(), EXPECTED_TOOLS);
  for (const t of tools) {
    assert.ok(!/approve/i.test(t.name), `${t.name} must not be an approve tool`);
    assert.ok(typeof t.description === "string" && t.description.length > 40, `${t.name} needs a real description`);
    assert.ok(!t.description.includes("\u2014"), `${t.name} description has an em dash`);
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.inputSchema.additionalProperties, false, `${t.name} must be strict`);
    for (const req of t.inputSchema.required ?? []) {
      assert.ok(req in t.inputSchema.properties, `${t.name} requires unknown property ${req}`);
    }
  }
  const record = tools.find((t) => t.name === "interview_record");
  const item = record.inputSchema.properties.proposals.items;
  assert.equal(item.additionalProperties, false);
  assert.deepEqual([...item.required].sort(), ["path", "quote", "value"]);
  assert.equal(item.properties.correction.type, "boolean");
  assert.match(item.properties.correction.description, /explicitly changes/);
  assert.deepEqual(record.inputSchema.required.sort(), ["proposals", "reply", "sessionId"]);
  // The rules are taught in the descriptions.
  assert.match(record.description, /quote/i);
  assert.match(record.description, /never invent/i);
  assert.match(tools.find((t) => t.name === "interview_next").description, /dashboard/i);
});

test("round trip: list schemas, start, next, record accepted, record rejected", async () => {
  const listed = await client.call("interview_list_schemas", {});
  assert.equal(listed.isError, false);
  assert.equal(listed.content.length, 1);
  assert.equal(listed.content[0].type, "text");
  const ids = listed.body.map((s) => s.id);
  const schemaId = listed.body.find((s) => /tour-onboarding/.test(s.id))?.id;
  assert.ok(schemaId, `tour-onboarding missing from ${JSON.stringify(ids)}`);

  const started = await client.call("interview_start", { schemaId, lang: "en", label: "mcp test" });
  assert.equal(started.isError, false);
  const { sessionId, plan } = started.body;
  assert.match(sessionId, /^[a-z0-9-]{8,64}$/);
  assert.equal(plan.step, "ask");
  assert.ok(plan.questions.length >= 1 && plan.questions.length <= 3);

  const next = await client.call("interview_next", { sessionId });
  assert.equal(next.isError, false);
  assert.equal(next.body.step, "ask");
  assert.deepEqual(
    next.body.questions.map((q) => q.path),
    plan.questions.map((q) => q.path),
  );

  const status = await client.call("interview_status", { sessionId });
  assert.equal(status.body.sessionId, sessionId);
  assert.equal(status.body.schemaId, schemaId);

  const reply = "We are called Sendero Verde Tours.";
  const ok = await client.call("interview_record", {
    sessionId,
    reply,
    proposals: [{ path: "/operator/businessName", value: "Sendero Verde Tours", quote: "Sendero Verde Tours" }],
  });
  assert.equal(ok.isError, false);
  assert.deepEqual(ok.body.accepted, [{ path: "/operator/businessName", status: "confirmed" }]);
  assert.deepEqual(ok.body.rejected, []);
  assert.ok(ok.body.plan);

  const bad = await client.call("interview_record", {
    sessionId,
    reply: "Our WhatsApp is +593 99 000 0000.",
    proposals: [{ path: "/operator/contact", value: "reservas@example.com", quote: "reservas@example.com" }],
  });
  assert.equal(bad.isError, false);
  assert.equal(bad.body.accepted.length, 0);
  assert.equal(bad.body.rejected.length, 1);
  assert.equal(bad.body.rejected[0].path, "/operator/contact");
  assert.equal(typeof bad.body.rejected[0].reason, "string");

  const unknownPath = await client.call("interview_record", {
    sessionId,
    reply: "I have a hat.",
    proposals: [{ path: "/operator/hat", value: "red", quote: "hat" }],
  });
  assert.equal(unknownPath.body.rejected.length, 1);
  assert.equal(unknownPath.body.rejected[0].path, "/operator/hat");

  const listedSessions = await client.call("interview_list_sessions", {});
  assert.ok(listedSessions.body.some((s) => s.sessionId === sessionId));
});

test("export before approval is an error result with its code", async () => {
  const schemaId = (await client.call("interview_list_schemas", {})).body.find((s) => /tour-onboarding/.test(s.id)).id;
  const { sessionId } = (await client.call("interview_start", { schemaId })).body;
  const res = await client.call("interview_export", { sessionId, format: "markdown" });
  assert.equal(res.isError, true);
  assert.equal(res.body.error, "not-approved");
});

test("error results: unknown session, unknown schema, bad input", async () => {
  const unknownSession = await client.call("interview_next", { sessionId: "s-000000000000" });
  assert.equal(unknownSession.isError, true);
  assert.equal(unknownSession.body.error, "unknown-session");

  const unknownSchema = await client.call("interview_start", { schemaId: "does-not-exist" });
  assert.equal(unknownSchema.isError, true);
  assert.equal(unknownSchema.body.error, "unknown-schema");

  const badId = await client.call("interview_next", { sessionId: "../../etc/passwd" });
  assert.equal(badId.isError, true);
  assert.equal(badId.body.error, "bad-input");

  const extra = await client.call("interview_list_schemas", { surprise: true });
  assert.equal(extra.isError, true);
  assert.equal(extra.body.error, "bad-input");

  const missing = await client.call("interview_record", { sessionId: "s-000000000000", reply: "hi" });
  assert.equal(missing.isError, true);
  assert.equal(missing.body.error, "bad-input");

  const badProposal = await client.call("interview_record", {
    sessionId: "s-000000000000",
    reply: "hi",
    proposals: [{ path: "/a", value: 1, quote: "hi", extra: 1 }],
  });
  assert.equal(badProposal.isError, true);
  assert.equal(badProposal.body.error, "bad-input");

  const badFormat = await client.call("interview_export", { sessionId: "s-000000000000", format: "pdf" });
  assert.equal(badFormat.isError, true);
  assert.equal(badFormat.body.error, "bad-input");
});

test("an unknown tool is a JSON-RPC error and there is no approve tool to call", async () => {
  const res = await client.request("tools/call", { name: "interview_approve", arguments: {} });
  assert.equal(res.error.code, -32602);
  assert.equal(res.result, undefined);
});

test("answer text never reaches stderr", async () => {
  const secret = "Zanzibar-quokka-7731";
  const schemaId = (await client.call("interview_list_schemas", {})).body.find((s) => /tour-onboarding/.test(s.id)).id;
  const { sessionId } = (await client.call("interview_start", { schemaId })).body;
  await client.call("interview_record", {
    sessionId,
    reply: `Our business is ${secret}.`,
    proposals: [{ path: "/operator/businessName", value: secret, quote: secret }],
  });
  assert.ok(!client.stderr.includes(secret));
});

test("a correction replaces the value; the same value without the flag is a conflict", async () => {
  const schemaId = (await client.call("interview_list_schemas", {})).body.find((s) => /tour-onboarding/.test(s.id)).id;
  const NAME = "/operator/businessName";
  const record = (sessionId, reply, quote, extra = {}) =>
    client.call("interview_record", { sessionId, reply, proposals: [{ path: NAME, value: quote === "Sendero Verde Tours" ? quote : "Camino Real Tours", quote, ...extra }] });

  const a = (await client.call("interview_start", { schemaId })).body.sessionId;
  await record(a, "We are Sendero Verde Tours.", "Sendero Verde Tours");
  const corrected = await record(a, "Sorry, I meant Camino Real Tours.", "I meant Camino Real Tours", { correction: true });
  assert.equal(corrected.isError, false);
  assert.deepEqual(corrected.body.conflicts, []);
  assert.deepEqual(corrected.body.accepted, [
    {
      path: NAME,
      status: "confirmed",
      corrected: true,
      replaced: { value: "Sendero Verde Tours", quote: "Sendero Verde Tours" },
    },
  ]);
  assert.equal((await client.call("interview_status", { sessionId: a })).body.counts.conflict, 0);

  const b = (await client.call("interview_start", { schemaId })).body.sessionId;
  await record(b, "We are Sendero Verde Tours.", "Sendero Verde Tours");
  const conflict = await record(b, "Sorry, I meant Camino Real Tours.", "I meant Camino Real Tours");
  assert.deepEqual(conflict.body.accepted, []);
  assert.equal(conflict.body.conflicts.length, 1);

  const badQuote = await record(a, "Camino Real Tours.", "make that Camino Real Tours", { correction: true });
  assert.equal(badQuote.body.rejected[0].reason, "quote-not-found");
});
