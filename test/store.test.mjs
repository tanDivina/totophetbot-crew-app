import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import * as store from "../lib/store.mjs";

const ORIGINAL_ENV = process.env.TOTOPHETBOT_DATA;

/** @type {string} */
let tmp;

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), "tpb-store-"));
  process.env.TOTOPHETBOT_DATA = tmp;
});

afterEach(async () => {
  if (ORIGINAL_ENV === undefined) delete process.env.TOTOPHETBOT_DATA;
  else process.env.TOTOPHETBOT_DATA = ORIGINAL_ENV;
  await rm(tmp, { recursive: true, force: true });
});

const rec = (id, over = {}) => ({
  id,
  schemaId: "tour-onboarding",
  label: "Label",
  lang: "en",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  session: '{"version":1}',
  ...over,
});

const sessionsPath = () => path.join(tmp, "sessions");

describe("dataDir", () => {
  it("uses TOTOPHETBOT_DATA when it is set", () => {
    assert.equal(store.dataDir(), path.resolve(tmp));
  });

  it("falls back to the app folder under ~/.kiro/crew/apps", () => {
    const expected = path.join(os.homedir(), ".kiro", "crew", "apps", "totophetbot-interviews", "data");
    delete process.env.TOTOPHETBOT_DATA;
    assert.equal(store.dataDir(), expected);
    process.env.TOTOPHETBOT_DATA = "   ";
    assert.equal(store.dataDir(), expected);
  });
});

describe("isValidId and newId", () => {
  it("accepts 8 to 64 characters of a-z, 0-9 and dash", () => {
    for (const id of ["s-0123456789ab", "abcdefgh", "a".repeat(64), "s-abc-def-12"]) {
      assert.equal(store.isValidId(id), true, id);
    }
  });

  it("rejects everything else", () => {
    const bad = [
      "",
      "short",
      "a".repeat(65),
      "S-0123456789AB",
      "../etc/passwd",
      "s-0123/456789",
      "s-0123456789ab.json",
      "s_0123456789",
      "s-0123456789ab\n",
      null,
      undefined,
      42,
      {},
    ];
    for (const id of bad) assert.equal(store.isValidId(id), false, String(id));
  });

  it("makes ids of s- and 12 hex characters that are valid and unique", () => {
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const id = store.newId();
      assert.match(id, /^s-[0-9a-f]{12}$/);
      assert.equal(store.isValidId(id), true);
      seen.add(id);
    }
    assert.equal(seen.size, 200);
  });
});

describe("readSession and writeSession", () => {
  it("round trips a record to sessions/<id>.json", async () => {
    const record = rec("s-0123456789ab", { label: "Ana, Sendero Verde" });
    await store.writeSession(record);
    assert.deepEqual(await store.readSession("s-0123456789ab"), record);
    const onDisk = JSON.parse(await readFile(path.join(sessionsPath(), "s-0123456789ab.json"), "utf8"));
    assert.deepEqual(onDisk, record);
  });

  it("returns null for a missing session and for an invalid id", async () => {
    assert.equal(await store.readSession("s-0123456789ab"), null);
    assert.equal(await store.readSession("../outside"), null);
    assert.equal(await store.readSession(undefined), null);
  });

  it("replaces an existing record", async () => {
    await store.writeSession(rec("s-0123456789ab", { label: "one" }));
    await store.writeSession(rec("s-0123456789ab", { label: "two" }));
    assert.equal((await store.readSession("s-0123456789ab")).label, "two");
  });

  it("leaves no temp files behind, also with many writes at once", async () => {
    const id = "s-0123456789ab";
    await Promise.all(Array.from({ length: 25 }, (_, i) => store.writeSession(rec(id, { label: `L${i}` }))));
    assert.deepEqual(await readdir(sessionsPath()), [`${id}.json`]);
    const read = await store.readSession(id);
    assert.match(read.label, /^L\d+$/);
  });

  it("refuses an invalid id before touching the disk", async () => {
    await assert.rejects(store.writeSession(rec("../evil-session")), (e) => {
      assert.ok(e instanceof store.StoreError);
      assert.equal(e.code, "bad-id");
      return true;
    });
    assert.deepEqual(await readdir(tmp), []);
  });

  it("refuses a malformed record", async () => {
    await assert.rejects(store.writeSession({ id: "s-0123456789ab" }), (e) => {
      assert.ok(e instanceof store.StoreError);
      assert.equal(e.code, "bad-record");
      return true;
    });
  });

  it("throws corrupt for a file that is not a record, without echoing its content", async () => {
    await mkdir(sessionsPath(), { recursive: true });
    await writeFile(path.join(sessionsPath(), "s-garbage00001.json"), "my secret answer {");
    await writeFile(path.join(sessionsPath(), "s-wrongid00001.json"), JSON.stringify(rec("s-someoneelse1")));
    for (const id of ["s-garbage00001", "s-wrongid00001"]) {
      await assert.rejects(store.readSession(id), (e) => {
        assert.ok(e instanceof store.StoreError);
        assert.equal(e.code, "corrupt");
        assert.ok(!e.message.includes("secret"));
        return true;
      });
    }
  });
});

describe("listSessionFiles", () => {
  it("returns [] when the data folder has no sessions yet", async () => {
    assert.deepEqual(await store.listSessionFiles(), []);
  });

  it("returns metadata only, newest updatedAt first, ties by id", async () => {
    await store.writeSession(rec("s-aaaaaaaaaaaa", { updatedAt: "2026-01-02T00:00:00.000Z" }));
    await store.writeSession(rec("s-cccccccccccc", { updatedAt: "2026-03-01T00:00:00.000Z" }));
    await store.writeSession(rec("s-bbbbbbbbbbbb", { updatedAt: "2026-02-01T00:00:00.000Z" }));
    await store.writeSession(rec("s-dddddddddddd", { updatedAt: "2026-02-01T00:00:00.000Z" }));
    const list = await store.listSessionFiles();
    assert.deepEqual(
      list.map((m) => m.id),
      ["s-cccccccccccc", "s-bbbbbbbbbbbb", "s-dddddddddddd", "s-aaaaaaaaaaaa"],
    );
    for (const meta of list) {
      assert.deepEqual(Object.keys(meta).sort(), ["createdAt", "id", "label", "lang", "schemaId", "updatedAt"]);
    }
  });

  it("skips temp files, other names and damaged files", async () => {
    await store.writeSession(rec("s-0123456789ab"));
    const dir = sessionsPath();
    await writeFile(path.join(dir, "notes.txt"), "hello");
    await writeFile(path.join(dir, "s-0123456789ab.json.tmp"), "{}");
    await writeFile(path.join(dir, ".s-0123456789ab.1.abcd.tmp"), "{}");
    await writeFile(path.join(dir, "Upper-Case-ID.json"), JSON.stringify(rec("Upper-Case-ID")));
    await writeFile(path.join(dir, "s-damaged00001.json"), "not json");
    const list = await store.listSessionFiles();
    assert.deepEqual(
      list.map((m) => m.id),
      ["s-0123456789ab"],
    );
  });
});
