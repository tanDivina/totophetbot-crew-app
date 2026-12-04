import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import * as iv from "../lib/interview.mjs";
import * as store from "../lib/store.mjs";

const ORIGINAL_ENV = process.env.TOTOPHETBOT_DATA;

/** @type {string} */
let tmp;

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), "tpb-interview-"));
  process.env.TOTOPHETBOT_DATA = tmp;
});

afterEach(async () => {
  if (ORIGINAL_ENV === undefined) delete process.env.TOTOPHETBOT_DATA;
  else process.env.TOTOPHETBOT_DATA = ORIGINAL_ENV;
  await rm(tmp, { recursive: true, force: true });
});

// ---------------------------------------------------------------- helpers

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const P = (pathName, value, quote, extra = {}) => ({ path: pathName, value, quote, ...extra });

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (e) => {
    assert.ok(e instanceof iv.InterviewError, `expected InterviewError, got ${e}`);
    assert.equal(e.code, code, e.message);
    return true;
  });
}

const startTour = (lang = "en", label = "Test") =>
  iv.startInterview({ schemaId: "tour-onboarding", lang, label });

/** A small user schema: two required fields, one with a localized question and one without. */
const MINI = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Mini",
  type: "object",
  required: ["name", "age"],
  properties: {
    name: {
      title: "Name",
      type: "string",
      minLength: 1,
      "x-interview": { question: { en: "What is your name?", es: "¿Cómo se llama?" } },
    },
    age: { title: "Age", type: "integer", minimum: 0 },
  },
};

async function installSchema(id, schema = MINI) {
  const dir = path.join(tmp, "schemas");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${id}.json`), JSON.stringify(schema));
}

/** Start a mini interview and take it to the approval step. */
async function miniAtApproval() {
  await installSchema("mini");
  const { sessionId } = await iv.startInterview({ schemaId: "mini", label: "Ana" });
  const res = await iv.recordReply(sessionId, {
    reply: "My name is Ana and I am 33",
    proposals: [P("/name", "Ana", "Ana"), P("/age", 33, "33")],
  });
  assert.equal(res.plan.step, "approval");
  const detail = await iv.getDetail(sessionId);
  return { sessionId, hash: detail.summary.hash };
}

/** Answers for every required field of schemas/tour-onboarding.json, one tour. */
const FIXTURE = {
  "/operator/businessName": { quote: "Sendero Verde Tours", value: "Sendero Verde Tours" },
  "/operator/contact": { quote: "WhatsApp +593 99 123 4567", value: "WhatsApp +593 99 123 4567" },
  "/operator/languagesSpoken": { quote: "Spanish and English", value: ["Spanish", "English"] },
  "/operator/paymentMethods": { quote: "cash or bank transfer", value: ["cash", "bank transfer"] },
  "/tours/0/name": { quote: "Sunrise walk to the waterfall", value: "Sunrise walk to the waterfall" },
  "/tours/0/description": {
    quote: "We hike through cloud forest to a 40 metre waterfall",
    value: "We hike through cloud forest to a 40 metre waterfall",
  },
  "/tours/0/durationMinutes": { quote: "three hours", value: 180 },
  "/tours/0/days": { quote: "Monday, Wednesday and Saturday", value: ["monday", "wednesday", "saturday"] },
  "/tours/0/startTimes": { quote: "6:30 am", value: ["06:30"] },
  "/tours/0/meetingPoint/place": { quote: "in front of the church", value: "In front of the church" },
  "/tours/0/meetingPoint/directions": {
    quote: "two blocks up from the bus station",
    value: "Two blocks up from the bus station",
  },
  "/tours/0/pricePerPerson": { quote: "35 US dollars", value: 35 },
  "/tours/0/currency": { quote: "US dollars", value: "USD" },
  "/tours/0/minGroup": { quote: "2 people", value: 2 },
  "/tours/0/maxGroup": { quote: "8 people", value: 8 },
  "/tours/0/included": { quote: "guide, entrance fee and a snack", value: ["Guide", "Entrance fee", "Snack"] },
  "/tours/0/weatherPolicy": {
    quote: "we run in light rain and I decide at 5 am",
    value: "Runs in light rain; the guide decides at 5 am",
  },
  "/tours/0/cancellationPolicy": {
    quote: "free cancellation until 24 hours before",
    value: "Free cancellation until 24 hours before the start",
  },
};

/** Answer what the planner asks, batch by batch, until the step is approval. */
async function answerAll(sessionId) {
  let plan = await iv.getPlan(sessionId);
  for (let i = 0; i < 20 && plan.step === "ask"; i++) {
    const quotes = [];
    const proposals = [];
    for (const q of plan.questions) {
      const fixture = FIXTURE[q.path];
      assert.ok(fixture, `no fixture for ${q.path} (${q.kind})`);
      assert.equal(q.kind, "ask", q.path);
      quotes.push(fixture.quote);
      proposals.push(P(q.path, fixture.value, fixture.quote));
    }
    const res = await iv.recordReply(sessionId, { reply: quotes.join(". "), proposals });
    assert.deepEqual(res.rejected, []);
    assert.deepEqual(res.conflicts, []);
    plan = res.plan;
  }
  assert.equal(plan.step, "approval");
  return plan;
}

/** Edit the stored skeleton session behind the library's back. */
async function tamper(sessionId, edit) {
  const record = await store.readSession(sessionId);
  const session = JSON.parse(record.session);
  edit(session);
  await store.writeSession({ ...record, session: JSON.stringify(session) });
}

// ---------------------------------------------------------------- schemas

describe("listSchemas", () => {
  it("lists the bundled schemas with title, languages and field count", async () => {
    const list = await iv.listSchemas();
    const ids = list.map((s) => s.id);
    for (const id of ["devpost-writer", "finca-report", "tour-onboarding"]) assert.ok(ids.includes(id), id);
    assert.deepEqual(ids, [...ids].sort());
    const tour = list.find((s) => s.id === "tour-onboarding");
    assert.equal(tour.title, "Tour listing");
    assert.equal(tour.source, "bundled");
    assert.deepEqual(tour.languages, ["en", "es"]);
    assert.ok(tour.fieldCount > 20, `fieldCount ${tour.fieldCount}`);
  });

  it("adds user schemas, lets one with the same id win, and skips unusable files", async () => {
    await installSchema("mini");
    await installSchema("tour-onboarding", MINI);
    const dir = path.join(tmp, "schemas");
    await writeFile(path.join(dir, "broken.json"), "{ not json");
    await writeFile(path.join(dir, "Bad Name.json"), JSON.stringify(MINI));
    await writeFile(path.join(dir, "no-properties.json"), JSON.stringify({ type: "object" }));

    const list = await iv.listSchemas();
    const ids = list.map((s) => s.id);
    assert.equal(ids.filter((id) => id === "tour-onboarding").length, 1);
    assert.ok(!ids.includes("broken"));
    assert.ok(!ids.includes("Bad Name"));
    assert.ok(!ids.includes("no-properties"));

    const mini = list.find((s) => s.id === "mini");
    assert.deepEqual(
      { title: mini.title, source: mini.source, languages: mini.languages, fieldCount: mini.fieldCount },
      { title: "Mini", source: "user", languages: ["en", "es"], fieldCount: 2 },
    );
    const overridden = list.find((s) => s.id === "tour-onboarding");
    assert.equal(overridden.source, "user");
    assert.equal(overridden.title, "Mini");
    assert.equal(list.find((s) => s.id === "finca-report").source, "bundled");
  });
});

// ---------------------------------------------------------------- start and plan

describe("startInterview and plans", () => {
  it("starts a session and saves it in the data folder", async () => {
    const { sessionId, plan } = await startTour("en", "Sendero Verde");
    assert.match(sessionId, /^s-[0-9a-f]{12}$/);
    assert.equal(plan.step, "ask");
    assert.deepEqual(
      plan.questions.map((q) => [q.path, q.kind]),
      [
        ["/operator/businessName", "ask"],
        ["/operator/contact", "ask"],
        ["/operator/languagesSpoken", "ask"],
      ],
    );
    const record = await store.readSession(sessionId);
    assert.equal(record.schemaId, "tour-onboarding");
    assert.equal(record.label, "Sendero Verde");
    assert.equal(record.lang, "en");
    assert.equal(record.createdAt, record.updatedAt);

    const status = await iv.getStatus(sessionId);
    assert.deepEqual(Object.keys(status), ["sessionId", "schemaId", "label", "lang", "step", "counts", "updatedAt"]);
    assert.deepEqual(Object.keys(status.counts), ["confirmed", "proposed", "conflict", "skipped", "empty"]);
    assert.equal(status.step, "interviewing");
    assert.equal(status.counts.confirmed, 0);
    assert.equal(status.counts.empty, 23);
  });

  it("asks in English or Spanish, with examples as the hint", async () => {
    const en = await startTour("en");
    const es = await startTour("es");
    assert.equal(en.plan.questions[0].text, "What is the name of your business, as guests should see it?");
    assert.equal(en.plan.questions[0].hint, "Sendero Verde Tours");
    assert.equal(en.plan.questions[1].hint, "WhatsApp +593 99 000 0000; reservas@example.com");
    assert.equal(es.plan.questions[0].text, "¿Cómo se llama su negocio, tal como lo deben ver los huéspedes?");
    assert.equal(es.plan.questions[0].title, "Business name");
    assert.equal((await iv.getStatus(es.sessionId)).lang, "es");
  });

  it("falls back to English for a language the schema has no text for", async () => {
    const nl = await startTour("NL");
    assert.equal(nl.plan.questions[0].text, "What is the name of your business, as guests should see it?");
    assert.equal((await iv.getStatus(nl.sessionId)).lang, "nl");
  });

  it("falls back to the field title when a field has no question", async () => {
    await installSchema("mini");
    const { plan } = await iv.startInterview({ schemaId: "mini", lang: "es" });
    assert.deepEqual(
      plan.questions.map((q) => q.text),
      ["¿Cómo se llama?", "Age"],
    );
    assert.equal(plan.questions[1].hint, undefined);
  });

  it("uses the schema title as the label when none is given", async () => {
    await installSchema("mini");
    const { sessionId } = await iv.startInterview({ schemaId: "mini" });
    assert.equal((await iv.getStatus(sessionId)).label, "Mini");
  });

  it("rejects an unknown schema, a path-like schema id and a bad language", async () => {
    await rejectsWith(iv.startInterview({ schemaId: "nope" }), "unknown-schema");
    await rejectsWith(iv.startInterview({ schemaId: "../schemas/tour-onboarding" }), "unknown-schema");
    await rejectsWith(iv.startInterview({ schemaId: 42 }), "unknown-schema");
    await rejectsWith(iv.startInterview({ schemaId: "tour-onboarding", lang: "not a language!" }), "bad-input");
    await rejectsWith(iv.startInterview({ schemaId: "tour-onboarding", label: 5 }), "bad-input");
    await rejectsWith(iv.startInterview(undefined), "bad-input");
  });

  it("validates session ids before any file access", async () => {
    await rejectsWith(iv.getPlan("../etc/passwd"), "bad-input");
    await rejectsWith(iv.getStatus(undefined), "bad-input");
    await rejectsWith(iv.exportSession("../x", "json"), "bad-input");
    await rejectsWith(iv.getPlan("s-000000000000"), "unknown-session");
  });

  it("treats a damaged session file as unknown and leaves it out of the list", async () => {
    await startTour();
    await mkdir(path.join(tmp, "sessions"), { recursive: true });
    await writeFile(path.join(tmp, "sessions", "s-damaged00001.json"), "garbage");
    await rejectsWith(iv.getPlan("s-damaged00001"), "unknown-session");
    assert.equal((await iv.listSessions()).length, 1);
  });
});

// ---------------------------------------------------------------- recording replies

describe("recordReply", () => {
  it("confirms a value the person stated and moves the plan on", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "My business is called Sendero Verde Tours.",
      proposals: [P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours")],
    });
    assert.deepEqual(res.accepted, [{ path: "/operator/businessName", status: "confirmed" }]);
    assert.deepEqual(res.rejected, []);
    assert.deepEqual(res.conflicts, []);
    assert.equal(res.plan.step, "ask");
    assert.deepEqual(
      res.plan.questions.map((q) => q.path),
      ["/operator/contact", "/operator/languagesSpoken", "/operator/paymentMethods"],
    );
    const status = await iv.getStatus(sessionId);
    assert.equal(status.counts.confirmed, 1);
    assert.equal(status.step, "interviewing");
  });

  it("accepts a quote that differs only in case and spacing", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "It is SENDERO   VERDE Tours",
      proposals: [P("/operator/businessName", "Sendero Verde Tours", "sendero verde tours")],
    });
    assert.deepEqual(res.accepted, [{ path: "/operator/businessName", status: "confirmed" }]);
  });

  it("rejects a quote that is not in the reply and stores nothing", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "We are a small tour company",
      proposals: [P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours")],
    });
    assert.deepEqual(res.accepted, []);
    assert.equal(res.rejected.length, 1);
    assert.equal(res.rejected[0].path, "/operator/businessName");
    assert.equal(res.rejected[0].reason, "quote-not-found");
    assert.equal(typeof res.rejected[0].detail, "string");
    assert.ok(!JSON.stringify(res.rejected).includes("Sendero Verde Tours"));
    assert.equal((await iv.getStatus(sessionId)).counts.confirmed, 0);
    assert.equal(res.plan.questions[0].path, "/operator/businessName");
  });

  it("rejects an unknown path and an item that was not added, without echoing the quote", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "zebra-quote-xyz",
      proposals: [
        P("/operator/nope", "x", "zebra-quote-xyz"),
        P("not-a-pointer", "x", "zebra-quote-xyz"),
        P("/tours/5/name", "x", "zebra-quote-xyz"),
      ],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [
        ["/operator/nope", "unknown-path"],
        ["not-a-pointer", "unknown-path"],
        ["/tours/5/name", "unknown-path"],
      ],
    );
    assert.deepEqual(res.accepted, []);
    assert.ok(!JSON.stringify(res.rejected).includes("zebra-quote-xyz"));
  });

  it("rejects a value that does not fit the field", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "The name is 42 and it costs free",
      proposals: [
        P("/operator/businessName", 42, "42"),
        P("/tours/0/pricePerPerson", "free", "free"),
        P("/tours/0/durationMinutes", 0, "0"),
      ],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [
        ["/operator/businessName", "invalid-value"],
        ["/tours/0/pricePerPerson", "invalid-value"],
        ["/tours/0/durationMinutes", "invalid-value"],
      ],
    );
    assert.match(res.rejected[0].detail, /type/);
    assert.equal((await iv.getStatus(sessionId)).counts.confirmed, 0);
  });

  it("says how to write a date when a date field gets a spoken date", async () => {
    await installSchema("dated", {
      type: "object",
      required: ["day"],
      properties: { day: { title: "Day", type: "string", format: "date" } },
    });
    const { sessionId } = await iv.startInterview({ schemaId: "dated", label: "Guest" });
    const reply = "We'd like Saturday December 12, 2026";
    const bad = await iv.recordReply(sessionId, { reply, proposals: [P("/day", "Saturday December 12, 2026", "Saturday December 12, 2026")] });
    assert.equal(bad.rejected[0].reason, "invalid-value");
    assert.match(bad.rejected[0].detail, /format is date/);
    assert.match(bad.rejected[0].detail, /YYYY-MM-DD/);
    const good = await iv.recordReply(sessionId, { reply, proposals: [P("/day", "2026-12-12", "Saturday December 12, 2026")] });
    assert.deepEqual(good.accepted, [{ path: "/day", status: "confirmed" }]);
  });

  it("lists the allowed values when a value is not one of them", async () => {
    await installSchema("days", {
      type: "object",
      required: ["days"],
      properties: { days: { title: "Days", type: "array", items: { type: "string", enum: ["monday", "tuesday"] } } },
    });
    const { sessionId } = await iv.startInterview({ schemaId: "days", label: "Op" });
    const reply = "We run on Tuesday";
    const bad = await iv.recordReply(sessionId, { reply, proposals: [P("/days", ["Tuesday"], "Tuesday")] });
    assert.equal(bad.rejected[0].reason, "invalid-value");
    assert.match(bad.rejected[0].detail, /allowed values: "monday", "tuesday"/);
    const good = await iv.recordReply(sessionId, { reply, proposals: [P("/days", ["tuesday"], "Tuesday")] });
    assert.equal(good.accepted[0].status, "confirmed");
  });

  it("keeps good proposals when other proposals in the same reply are rejected", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "Sendero Verde Tours, reachable on WhatsApp +593 99 123 4567",
      proposals: [
        P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours"),
        P("/operator/contact", "WhatsApp +593 99 123 4567", "not in the reply"),
      ],
    });
    assert.deepEqual(res.accepted, [{ path: "/operator/businessName", status: "confirmed" }]);
    assert.deepEqual(
      res.rejected.map((r) => r.reason),
      ["quote-not-found"],
    );
  });

  it("keeps a vague or inferred value proposed until the person confirms it", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "The tour takes a few hours and costs about thirty dollars.",
      proposals: [
        P("/tours/0/durationMinutes", 180, "a few hours", { vague: true }),
        P("/tours/0/currency", "USD", "dollars", { inferred: true }),
      ],
    });
    assert.deepEqual(res.accepted, [
      { path: "/tours/0/durationMinutes", status: "proposed" },
      { path: "/tours/0/currency", status: "proposed" },
    ]);
    const status = await iv.getStatus(sessionId);
    assert.equal(status.counts.proposed, 2);
    assert.equal(status.counts.confirmed, 0);

    const [first, second, third] = res.plan.questions;
    assert.equal(first.kind, "confirm");
    assert.equal(first.path, "/tours/0/durationMinutes");
    assert.equal(first.proposed.value, 180);
    assert.equal(first.proposed.quote, "a few hours");
    assert.equal(second.kind, "confirm");
    assert.equal(second.path, "/tours/0/currency");
    assert.equal(third.kind, "ask");

    await iv.confirmField(sessionId, "/tours/0/durationMinutes");
    const after = await iv.confirmField(sessionId, "/tours/0/currency");
    assert.ok(after.plan.questions.every((q) => q.kind === "ask"));
    const detail = await iv.getDetail(sessionId);
    const duration = detail.fields.find((f) => f.path === "/tours/0/durationMinutes");
    assert.equal(duration.status, "confirmed");
    assert.equal(duration.value, 180);
    assert.equal(detail.counts.confirmed, 2);
  });

  it("refuses to confirm a field that is not proposed", async () => {
    const { sessionId } = await startTour();
    await rejectsWith(iv.confirmField(sessionId, "/operator/businessName"), "bad-input");
    await rejectsWith(iv.confirmField(sessionId, "/operator/nope"), "bad-input");
    await rejectsWith(iv.confirmField(sessionId, ""), "bad-input");
  });

  it("validates the input shape", async () => {
    const { sessionId } = await startTour();
    await rejectsWith(iv.recordReply(sessionId, undefined), "bad-input");
    await rejectsWith(iv.recordReply(sessionId, { reply: "", proposals: [] }), "bad-input");
    await rejectsWith(iv.recordReply(sessionId, { reply: "hi", proposals: "no" }), "bad-input");
    await rejectsWith(iv.recordReply(sessionId, { reply: "hi", proposals: [{ path: "/a", quote: "hi" }] }), "bad-input");
    await rejectsWith(
      iv.recordReply(sessionId, { reply: "hi", proposals: [P("/operator/businessName", "x", "hi", { vague: "yes" })] }),
      "bad-input",
    );
    const none = await iv.recordReply(sessionId, { reply: "I am not sure yet" });
    assert.deepEqual([none.accepted, none.rejected, none.conflicts], [[], [], []]);
  });
});

// ---------------------------------------------------------------- earlier replies

const NOTE =
  "Hi, this is Sendero Verde Tours. The tour takes about three hours. We go Tuesday, Thursday and Saturday, " +
  "starting at 5:30 in the morning. Max 8 people, no wait, make that 6.";

/** The stored source of a field, read from the skeleton session. */
async function sourceOf(sessionId, fieldPath) {
  const record = await store.readSession(sessionId);
  return JSON.parse(record.session).fields[fieldPath].source;
}

/** Answer the plan with FIXTURE quotes until `stop(plan)` is true. Returns that plan. */
async function answerUntil(sessionId, stop) {
  let plan = await iv.getPlan(sessionId);
  for (let i = 0; i < 20 && plan.step === "ask" && !stop(plan); i++) {
    const asks = plan.questions.filter((q) => q.kind === "ask");
    assert.ok(asks.length > 0, "the plan has only non-ask questions");
    const res = await iv.recordReply(sessionId, {
      reply: asks.map((q) => FIXTURE[q.path].quote).join(". "),
      proposals: asks.map((q) => P(q.path, FIXTURE[q.path].value, FIXTURE[q.path].quote)),
    });
    assert.deepEqual(res.rejected, []);
    plan = res.plan;
  }
  return plan;
}

describe("values from earlier replies", () => {
  it("records a field planned only in a later round from the quote in reply 1", async () => {
    const { sessionId } = await startTour();
    const first = await iv.recordReply(sessionId, {
      reply: NOTE,
      proposals: [P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours")],
    });
    assert.deepEqual(first.accepted, [{ path: "/operator/businessName", status: "confirmed" }]);

    const plan = await answerUntil(sessionId, (p) => p.questions.some((q) => q.path === "/tours/0/days"));
    assert.ok(plan.questions.some((q) => q.path === "/tours/0/days"), "days never came up");
    const later = await iv.recordReply(sessionId, {
      reply: "Like I said in my note.",
      proposals: [P("/tours/0/days", ["tuesday", "thursday", "saturday"], "Tuesday, Thursday and Saturday")],
    });
    assert.deepEqual(later.rejected, []);
    assert.deepEqual(later.accepted, [{ path: "/tours/0/days", status: "confirmed", fromEarlierReply: true }]);
    assert.deepEqual(await sourceOf(sessionId, "/tours/0/days"), {
      kind: "reply",
      turn: 0,
      quote: "Tuesday, Thursday and Saturday",
    });
    assert.ok(!later.plan.questions?.some((q) => q.path === "/tours/0/days"));
  });

  it("still rejects a quote that is in no reply, not even in the label", async () => {
    const { sessionId } = await startTour("en", "Cloud Forest Walks");
    await iv.recordReply(sessionId, { reply: NOTE, proposals: [] });
    const res = await iv.recordReply(sessionId, {
      reply: "Yes.",
      proposals: [
        P("/operator/businessName", "Cloud Forest Walks", "Cloud Forest Walks"),
        P("/tours/0/days", ["monday"], "Monday"),
      ],
    });
    assert.deepEqual(res.accepted, []);
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [
        ["/operator/businessName", "quote-not-found"],
        ["/tours/0/days", "quote-not-found"],
      ],
    );
  });

  it("keeps unplanned fields from reply 1 out of later ask questions; vague ones come back as confirm", async () => {
    const { sessionId } = await startTour();
    const first = await iv.recordReply(sessionId, {
      reply: NOTE,
      proposals: [
        P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours"),
        P("/tours/0/days", ["tuesday", "thursday", "saturday"], "Tuesday, Thursday and Saturday"),
        P("/tours/0/startTimes", ["05:30"], "5:30 in the morning"),
        P("/tours/0/maxGroup", 6, "make that 6"),
        P("/tours/0/durationMinutes", 180, "about three hours", { vague: true }),
      ],
    });
    assert.deepEqual(first.rejected, []);
    assert.deepEqual(
      first.accepted.map((a) => [a.path, a.status, a.fromEarlierReply]),
      [
        ["/operator/businessName", "confirmed", undefined],
        ["/tours/0/days", "confirmed", undefined],
        ["/tours/0/startTimes", "confirmed", undefined],
        ["/tours/0/maxGroup", "confirmed", undefined],
        ["/tours/0/durationMinutes", "proposed", undefined],
      ],
    );
    const seen = [];
    let plan = first.plan;
    for (let i = 0; i < 20 && plan.step === "ask"; i++) {
      seen.push(...plan.questions.map((q) => [q.path, q.kind]));
      const asks = plan.questions.filter((q) => q.kind === "ask");
      if (asks.length === 0) break;
      const res = await iv.recordReply(sessionId, {
        reply: asks.map((q) => FIXTURE[q.path].quote).join(". "),
        proposals: asks.map((q) => P(q.path, FIXTURE[q.path].value, FIXTURE[q.path].quote)),
      });
      assert.deepEqual(res.rejected, []);
      plan = res.plan;
    }
    for (const p of ["/tours/0/days", "/tours/0/startTimes", "/tours/0/maxGroup", "/tours/0/durationMinutes"]) {
      assert.ok(!seen.some(([path, kind]) => path === p && kind === "ask"), `${p} was asked again`);
    }
    assert.ok(seen.some(([path, kind]) => path === "/tours/0/durationMinutes" && kind === "confirm"));
  });

  it("raises a conflict when an earlier reply's value differs from a confirmed one", async () => {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, { reply: NOTE, proposals: [P("/tours/0/maxGroup", 6, "make that 6")] });
    const res = await iv.recordReply(sessionId, {
      reply: "Anything else?",
      proposals: [P("/tours/0/maxGroup", 8, "Max 8 people")],
    });
    assert.deepEqual(res.accepted, []);
    assert.deepEqual(res.conflicts.map((c) => [c.path, c.kept.value, c.incoming.value]), [["/tours/0/maxGroup", 6, 8]]);
  });
});

// ---------------------------------------------------------------- conflicts

describe("conflicts", () => {
  const NAME = "/operator/businessName";
  const KEPT = { value: "Sendero Verde Tours", quote: "Sendero Verde Tours" };
  const INCOMING = { value: "Camino Real Tours", quote: "Camino Real Tours" };

  async function makeConflict() {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, { reply: "Sendero Verde Tours", proposals: [P(NAME, KEPT.value, KEPT.quote)] });
    const res = await iv.recordReply(sessionId, {
      reply: "Actually it is Camino Real Tours",
      proposals: [P(NAME, INCOMING.value, INCOMING.quote)],
    });
    return { sessionId, res };
  }

  it("reports a different value for a confirmed field as a conflict and does not overwrite", async () => {
    const { sessionId, res } = await makeConflict();
    assert.deepEqual(res.accepted, []);
    assert.deepEqual(res.conflicts, [{ path: NAME, kept: KEPT, incoming: INCOMING }]);
    assert.deepEqual(res.rejected, []);

    const [first] = res.plan.questions;
    assert.equal(first.kind, "resolve-conflict");
    assert.equal(first.path, NAME);
    assert.deepEqual(first.conflict, { kept: KEPT, incoming: INCOMING });

    const status = await iv.getStatus(sessionId);
    assert.equal(status.counts.conflict, 1);
    assert.equal(status.counts.confirmed, 0);
    const field = (await iv.getDetail(sessionId)).fields.find((f) => f.path === NAME);
    assert.equal(field.status, "conflict");
    assert.deepEqual(field.conflict, { kept: KEPT, incoming: INCOMING });
  });

  it("treats the same value again as unchanged", async () => {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, { reply: "Sendero Verde Tours", proposals: [P(NAME, KEPT.value, KEPT.quote)] });
    const again = await iv.recordReply(sessionId, {
      reply: "Yes, Sendero Verde Tours",
      proposals: [P(NAME, KEPT.value, KEPT.quote)],
    });
    assert.deepEqual(again.accepted, [{ path: NAME, status: "unchanged" }]);
    assert.deepEqual(again.conflicts, []);
    assert.equal((await iv.getStatus(sessionId)).counts.confirmed, 1);
  });

  it("rejects new proposals for a field that is in conflict", async () => {
    const { sessionId } = await makeConflict();
    const res = await iv.recordReply(sessionId, {
      reply: "Third Name Tours",
      proposals: [P(NAME, "Third Name Tours", "Third Name Tours")],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [[NAME, "in-conflict"]],
    );
    assert.equal(res.plan.questions[0].kind, "resolve-conflict");
  });

  it("makes the in-conflict rejection name the next call, the path and both values", async () => {
    const { sessionId } = await makeConflict();
    const res = await iv.recordReply(sessionId, {
      reply: "Third Name Tours",
      proposals: [P(NAME, "Third Name Tours", "Third Name Tours")],
    });
    assert.equal(res.rejected.length, 1);
    const [rejection] = res.rejected;
    assert.equal(rejection.path, NAME);
    assert.equal(rejection.reason, "in-conflict");
    assert.match(rejection.detail, /interview_resolve_conflict/);
    assert.ok(rejection.detail.includes(`path "${NAME}"`), rejection.detail);
    assert.match(rejection.detail, /"kept"/);
    assert.match(rejection.detail, /"incoming"/);
    assert.deepEqual(rejection.kept, KEPT);
    assert.deepEqual(rejection.incoming, INCOMING);
    // The rejected value itself is not echoed back.
    assert.ok(!JSON.stringify(rejection).includes("Third Name Tours"));

    // The call the detail names settles the conflict.
    await iv.resolveConflict(sessionId, rejection.path, "incoming");
    assert.equal((await iv.getStatus(sessionId)).counts.conflict, 0);
  });

  for (const [choice, expected] of [
    ["kept", KEPT],
    ["incoming", INCOMING],
  ]) {
    it(`resolves a conflict with the ${choice} value`, async () => {
      const { sessionId } = await makeConflict();
      const { plan } = await iv.resolveConflict(sessionId, NAME, choice);
      assert.ok(plan.questions.every((q) => q.kind !== "resolve-conflict"));
      const field = (await iv.getDetail(sessionId)).fields.find((f) => f.path === NAME);
      assert.equal(field.status, "confirmed");
      assert.equal(field.value, expected.value);
      assert.equal(field.quote, expected.quote);
      assert.equal((await iv.getStatus(sessionId)).counts.conflict, 0);
    });
  }

  it("refuses a bad choice and a field that is not in conflict", async () => {
    const { sessionId } = await makeConflict();
    await rejectsWith(iv.resolveConflict(sessionId, NAME, "both"), "bad-input");
    await rejectsWith(iv.resolveConflict(sessionId, "/operator/contact", "kept"), "bad-input");
  });
});

// ---------------------------------------------------------------- corrections

describe("corrections", () => {
  const NAME = "/operator/businessName";
  const OLD = { value: "Sendero Verde Tours", quote: "Sendero Verde Tours" };

  async function withName() {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, { reply: "We are Sendero Verde Tours", proposals: [P(NAME, OLD.value, OLD.quote)] });
    return sessionId;
  }

  it("replaces a confirmed value when the person explicitly corrects it, without a conflict", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "Sorry, I meant Camino Real Tours, we renamed last year",
      proposals: [P(NAME, "Camino Real Tours", "Sorry, I meant Camino Real Tours", { correction: true })],
    });
    assert.deepEqual(res.conflicts, []);
    assert.deepEqual(res.rejected, []);
    assert.deepEqual(res.accepted, [{ path: NAME, status: "confirmed", corrected: true, replaced: OLD }]);
    assert.ok(res.plan.questions.every((q) => q.kind !== "resolve-conflict"));

    const status = await iv.getStatus(sessionId);
    assert.equal(status.counts.conflict, 0);
    assert.equal(status.counts.confirmed, 1);
    const field = (await iv.getDetail(sessionId)).fields.find((f) => f.path === NAME);
    assert.equal(field.status, "confirmed");
    assert.equal(field.value, "Camino Real Tours");
    assert.equal(field.quote, "Sorry, I meant Camino Real Tours");
  });

  it("still makes the same different value a conflict without the correction flag", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "Sorry, I meant Camino Real Tours, we renamed last year",
      proposals: [P(NAME, "Camino Real Tours", "Sorry, I meant Camino Real Tours")],
    });
    assert.deepEqual(res.accepted, []);
    assert.equal(res.conflicts.length, 1);
    assert.equal((await iv.getStatus(sessionId)).counts.conflict, 1);
  });

  it("rejects a correction whose quote is not in the reply and keeps the old value", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "Camino Real Tours",
      proposals: [P(NAME, "Camino Real Tours", "make that Camino Real Tours", { correction: true })],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [[NAME, "quote-not-found"]],
    );
    assert.deepEqual(res.accepted, []);
    const field = (await iv.getDetail(sessionId)).fields.find((f) => f.path === NAME);
    assert.equal(field.value, OLD.value);
  });

  it("rejects a correction with an invalid value", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "actually make that 5",
      proposals: [P(NAME, 5, "make that 5", { correction: true })],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [[NAME, "invalid-value"]],
    );
  });

  it("treats a correction on an empty field as a normal answer", async () => {
    const { sessionId } = await startTour();
    const res = await iv.recordReply(sessionId, {
      reply: "Actually we are Camino Real Tours",
      proposals: [P(NAME, "Camino Real Tours", "Actually we are Camino Real Tours", { correction: true })],
    });
    assert.deepEqual(res.accepted, [{ path: NAME, status: "confirmed" }]);
    assert.deepEqual(res.conflicts, []);
  });

  it("reports the same value with a correction flag as unchanged", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "Actually it is Sendero Verde Tours",
      proposals: [P(NAME, OLD.value, OLD.quote, { correction: true })],
    });
    assert.deepEqual(res.accepted, [{ path: NAME, status: "unchanged" }]);
  });

  it("keeps an inferred correction proposed until the person confirms it", async () => {
    const sessionId = await withName();
    const res = await iv.recordReply(sessionId, {
      reply: "Actually use the new name, Camino Real",
      proposals: [P(NAME, "Camino Real Tours", "Camino Real", { correction: true, inferred: true })],
    });
    assert.deepEqual(res.accepted, [{ path: NAME, status: "proposed", corrected: true, replaced: OLD }]);
    assert.equal(res.plan.questions[0].kind, "confirm");
    assert.equal((await iv.getStatus(sessionId)).counts.conflict, 0);
  });

  it("replaces a proposed value with a correction", async () => {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, {
      reply: "Something like Sendero Verde",
      proposals: [P(NAME, OLD.value, "Sendero Verde", { vague: true })],
    });
    const res = await iv.recordReply(sessionId, {
      reply: "No wait, make that Camino Real Tours",
      proposals: [P(NAME, "Camino Real Tours", "make that Camino Real Tours", { correction: true })],
    });
    assert.deepEqual(res.accepted, [
      { path: NAME, status: "confirmed", corrected: true, replaced: { value: OLD.value, quote: "Sendero Verde" } },
    ]);
  });

  it("still rejects a correction for a field that is in conflict", async () => {
    const sessionId = await withName();
    await iv.recordReply(sessionId, { reply: "Camino Real Tours", proposals: [P(NAME, "Camino Real Tours", "Camino Real Tours")] });
    const res = await iv.recordReply(sessionId, {
      reply: "Sorry, I meant Third Name Tours",
      proposals: [P(NAME, "Third Name Tours", "I meant Third Name Tours", { correction: true })],
    });
    assert.deepEqual(
      res.rejected.map((r) => [r.path, r.reason]),
      [[NAME, "in-conflict"]],
    );
  });

  it("refuses a correction flag that is not a boolean", async () => {
    const { sessionId } = await startTour();
    await rejectsWith(
      iv.recordReply(sessionId, { reply: "Camino", proposals: [P(NAME, "Camino", "Camino", { correction: "yes" })] }),
      "bad-input",
    );
  });
});

// ---------------------------------------------------------------- skip and items

describe("skipField and addItem", () => {
  it("skips a field, stops asking it, and lets the person answer it later", async () => {
    const { sessionId } = await startTour();
    const { plan } = await iv.skipField(sessionId, "/operator/contact");
    assert.deepEqual(
      plan.questions.map((q) => q.path),
      ["/operator/businessName", "/operator/languagesSpoken", "/operator/paymentMethods"],
    );
    const status = await iv.getStatus(sessionId);
    assert.equal(status.counts.skipped, 1);
    assert.equal(status.counts.empty, 22);

    const res = await iv.recordReply(sessionId, {
      reply: "OK, WhatsApp +593 99 123 4567",
      proposals: [P("/operator/contact", "WhatsApp +593 99 123 4567", "WhatsApp +593 99 123 4567")],
    });
    assert.deepEqual(res.accepted, [{ path: "/operator/contact", status: "confirmed" }]);
    assert.equal((await iv.getStatus(sessionId)).counts.skipped, 0);
  });

  it("refuses to skip an unknown field", async () => {
    const { sessionId } = await startTour();
    await rejectsWith(iv.skipField(sessionId, "/nope"), "bad-input");
  });

  it("adds an item to an array of objects and refuses other paths", async () => {
    const { sessionId } = await startTour();
    await iv.addItem(sessionId, "/tours");
    const detail = await iv.getDetail(sessionId);
    const second = detail.fields.find((f) => f.path === "/tours/1/name");
    assert.equal(second.status, "empty");
    assert.equal(second.section, "Tours 2");
    assert.equal(detail.counts.empty, 23 + 19);
    await rejectsWith(iv.addItem(sessionId, "/operator"), "bad-input");
    await rejectsWith(iv.addItem(sessionId, "/nope"), "bad-input");
  });
});

// ---------------------------------------------------------------- detail and list

describe("getDetail and listSessions", () => {
  it("lists every field with title, section, status and the quote of a stored value", async () => {
    const { sessionId } = await startTour();
    await iv.recordReply(sessionId, {
      reply: "Sendero Verde Tours",
      proposals: [P("/operator/businessName", "Sendero Verde Tours", "Sendero Verde Tours")],
    });
    const detail = await iv.getDetail(sessionId);
    assert.equal(detail.summary, undefined);
    assert.equal(detail.fields.length, 23);

    const name = detail.fields.find((f) => f.path === "/operator/businessName");
    assert.equal(name.title, "Business name");
    assert.equal(name.section, "Operator");
    assert.equal(name.status, "confirmed");
    assert.equal(name.value, "Sendero Verde Tours");
    assert.equal(name.quote, "Sendero Verde Tours");
    assert.equal(name.required, true);

    const contact = detail.fields.find((f) => f.path === "/operator/contact");
    assert.equal(contact.status, "empty");
    assert.equal(contact.value, undefined);

    assert.equal(detail.fields.find((f) => f.path === "/tours/0/name").section, "Tours 1");
    assert.equal(detail.fields.find((f) => f.path === "/tours/0/meetingPoint/place").section, "Tours 1 / Meeting point");
    assert.equal(detail.fields.find((f) => f.path === "/tours/0/pickupOptions").required, false);
  });

  it("puts top-level fields under the schema title", async () => {
    await installSchema("mini");
    const { sessionId } = await iv.startInterview({ schemaId: "mini" });
    const detail = await iv.getDetail(sessionId);
    assert.deepEqual(
      detail.fields.map((f) => [f.path, f.section]),
      [
        ["/name", "Mini"],
        ["/age", "Mini"],
      ],
    );
  });

  it("lists sessions newest update first", async () => {
    const a = await startTour("en", "A");
    await sleep(10);
    const b = await startTour("en", "B");
    let list = await iv.listSessions();
    assert.deepEqual(
      list.map((s) => s.sessionId),
      [b.sessionId, a.sessionId],
    );
    await sleep(10);
    await iv.skipField(a.sessionId, "/operator/contact");
    list = await iv.listSessions();
    assert.deepEqual(
      list.map((s) => [s.sessionId, s.label]),
      [
        [a.sessionId, "A"],
        [b.sessionId, "B"],
      ],
    );
    assert.equal(list[0].counts.skipped, 1);
  });
});

// ---------------------------------------------------------------- approval and export

describe("approval", () => {
  it("shows the summary with its hash and the review route once the interview is ready", async () => {
    const { sessionId, hash } = await miniAtApproval();
    const plan = await iv.getPlan(sessionId);
    assert.deepEqual(plan, { step: "approval", reviewRoute: `/apps/totophetbot-interviews?session=${sessionId}` });
    assert.match(hash, /^[0-9a-f]{64}$/);
    const detail = await iv.getDetail(sessionId);
    assert.equal(detail.step, "approval");
    assert.equal(detail.summary.rows.length, 2);
    assert.equal(detail.summary.hash, (await iv.getDetail(sessionId)).summary.hash);
  });

  it("is not ready while questions are open", async () => {
    await installSchema("mini");
    const { sessionId } = await iv.startInterview({ schemaId: "mini" });
    await rejectsWith(iv.approve(sessionId, "0".repeat(64)), "not-ready");
  });

  it("refuses a wrong hash and accepts the right one once", async () => {
    const { sessionId, hash } = await miniAtApproval();
    await rejectsWith(iv.approve(sessionId, "0".repeat(64)), "hash-mismatch");
    await rejectsWith(iv.approve(sessionId, ""), "bad-input");
    await rejectsWith(iv.approve(sessionId, 123), "bad-input");
    assert.equal((await iv.getStatus(sessionId)).step, "approval");

    const status = await iv.approve(sessionId, hash);
    assert.equal(status.step, "approved");
    assert.equal(status.sessionId, sessionId);
    const detail = await iv.getDetail(sessionId);
    assert.equal(detail.step, "approved");
    assert.equal(detail.approval.hash, hash);
    await rejectsWith(iv.approve(sessionId, hash), "not-ready");
  });
});

describe("exportSession", () => {
  it("is refused before approval", async () => {
    const { sessionId } = await miniAtApproval();
    await rejectsWith(iv.exportSession(sessionId, "json"), "not-approved");
    await rejectsWith(iv.exportSession(sessionId, "markdown"), "not-approved");
    await installSchema("mini");
    const open = await iv.startInterview({ schemaId: "mini" });
    await rejectsWith(iv.exportSession(open.sessionId, "json"), "not-approved");
  });

  it("refuses an unknown format", async () => {
    const { sessionId, hash } = await miniAtApproval();
    await iv.approve(sessionId, hash);
    await rejectsWith(iv.exportSession(sessionId, "pdf"), "bad-input");
  });

  it("exports JSON and Markdown after approval", async () => {
    const { sessionId, hash } = await miniAtApproval();
    await iv.approve(sessionId, hash);
    const json = await iv.exportSession(sessionId, "json");
    assert.equal(json.filename, `mini-${sessionId}.json`);
    assert.deepEqual(JSON.parse(json.content), { name: "Ana", age: 33 });
    const md = await iv.exportSession(sessionId, "markdown");
    assert.equal(md.filename, `mini-${sessionId}.md`);
    assert.ok(md.content.startsWith("# Mini\n"));
    assert.ok(md.content.includes("- **Name:** Ana"));
  });

  it("is refused again after the person changes an answer, and the old hash no longer approves", async () => {
    const { sessionId, hash } = await miniAtApproval();
    await iv.approve(sessionId, hash);
    await iv.exportSession(sessionId, "json");

    const { plan } = await iv.skipField(sessionId, "/age");
    assert.equal(plan.step, "approval");
    await rejectsWith(iv.exportSession(sessionId, "json"), "not-approved");
    const detail = await iv.getDetail(sessionId);
    assert.equal(detail.step, "approval");
    assert.notEqual(detail.summary.hash, hash);
    await rejectsWith(iv.approve(sessionId, hash), "hash-mismatch");
  });

  it("is refused when the stored values no longer match the approved hash", async () => {
    const { sessionId, hash } = await miniAtApproval();
    await iv.approve(sessionId, hash);
    await tamper(sessionId, (session) => {
      session.fields["/name"].value = "Someone Else";
    });
    await rejectsWith(iv.exportSession(sessionId, "json"), "changed-since-approval");
    await rejectsWith(iv.exportSession(sessionId, "markdown"), "changed-since-approval");
  });
});

// ---------------------------------------------------------------- full interview

describe("full interview on tour-onboarding", () => {
  it("runs from start to approval and ends in a Markdown and JSON export", async () => {
    const { sessionId } = await startTour("en", "Sendero Verde Tours");
    const plan = await answerAll(sessionId);
    assert.equal(plan.reviewRoute, `/apps/totophetbot-interviews?session=${sessionId}`);

    const detail = await iv.getDetail(sessionId);
    assert.equal(detail.step, "approval");
    assert.equal(detail.counts.confirmed, Object.keys(FIXTURE).length);
    assert.equal(detail.summary.rows.length, Object.keys(FIXTURE).length);
    const hash = detail.summary.hash;

    await rejectsWith(iv.exportSession(sessionId, "markdown"), "not-approved");
    await rejectsWith(iv.approve(sessionId, "f".repeat(64)), "hash-mismatch");
    const approved = await iv.approve(sessionId, hash);
    assert.equal(approved.step, "approved");

    const md = await iv.exportSession(sessionId, "markdown");
    assert.equal(md.filename, `tour-onboarding-${sessionId}.md`);
    assert.ok(md.content.startsWith("# Tour listing\n"));
    assert.ok(md.content.includes("- **Business name:** Sendero Verde Tours"));
    assert.ok(md.content.includes("- **Currency (ISO 4217 code):** USD"));
    assert.ok(md.content.includes(`Content hash: \`${hash}\``));

    const json = JSON.parse((await iv.exportSession(sessionId, "json")).content);
    assert.equal(json.operator.businessName, "Sendero Verde Tours");
    assert.deepEqual(json.operator.languagesSpoken, ["Spanish", "English"]);
    assert.equal(json.tours.length, 1);
    assert.equal(json.tours[0].pricePerPerson, 35);
    assert.equal(json.tours[0].meetingPoint.place, "In front of the church");
    assert.deepEqual(json.tours[0].days, ["monday", "wednesday", "saturday"]);
  });
});
