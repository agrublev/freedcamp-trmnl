import test from "node:test";
import assert from "node:assert/strict";
import { cleanTitle, dueLabel, summarize } from "../src/summarize.mjs";
import { createClient } from "../src/freedcamp.mjs";

const now = new Date(2026, 11, 27, 10, 0);
const day = (n) => new Date(2026, 11, 27 + n).getTime() / 1000;
let id = 0;
const task = (over = {}) => ({ id: String(++id), title: `Task ${id}`, status: 0, priority: 0, order: id, list_id: "1", list_title: "Sprint", h_parent_id: "", due_ts: null, ...over });
const names = (r, name) => (r.sections.find((s) => s.name === name)?.tasks || []).map((t) => t.title);

test("due labels follow the local day", () => {
  assert.deepEqual([null, day(-1), day(0), day(1), day(3)].map((d) => dueLabel(d, now)), ["", "Overdue", "Today", "Tomorrow", "Dec 30"]);
});

test("titles lose links and emoji and are shortened", () => {
  assert.equal(cleanTitle("🚀 Ship  it https://x.co/a"), "Ship it");
  assert.equal(cleanTitle("a".repeat(100)).length, 68);
});

test("due and 'Do today' tasks go to today; done tasks and headings are hidden", () => {
  const heading = task({ title: "DO TODAY" });
  const r = summarize([heading, task({ title: "Sub", h_parent_id: heading.id }), task({ title: "Late", due_ts: day(-2) }), task({ title: "Later", due_ts: day(5) }), task({ title: "Done", status: 1 })], { projectName: "P", now });
  assert.deepEqual(names(r, "DO TODAY").sort(), ["Late", "Sub"]);
  assert.deepEqual(names(r, "UP NEXT"), ["Later"]);
  assert.deepEqual(r.stats, { open: 3, today: 2, high: 0, overdue: 1 });
});

test("list filter, order and overflow count", () => {
  const many = Array.from({ length: 15 }, () => task());
  const r = summarize([...many, task({ title: "High", priority: 3 }), task({ title: "Started", status: 2 }), task({ list_id: "2" })], { projectName: "P", listId: "1", now });
  assert.deepEqual(names(r, "UP NEXT").slice(0, 2), ["Started", "High"]);
  assert.equal(r.more, 6);
  assert.equal(r.list, "Sprint");
});

test("an empty project gives no sections", () => {
  assert.deepEqual(summarize([], { projectName: "P", now }).sections, []);
});

test("tasks are paged and de-duplicated; errors hide the key", async () => {
  const pages = [{ tasks: [{ id: 1 }, { id: 2 }], meta: { has_more: true } }, { tasks: [{ id: 2 }, { id: 3 }], meta: { has_more: false } }];
  const ok = createClient({ apiKey: "KEY", apiSecret: "S", fetchFn: async () => ({ ok: true, json: async () => ({ data: pages.shift() }) }) });
  assert.equal((await ok.tasks("9")).length, 3);
  const bad = createClient({ apiKey: "KEY", apiSecret: "S", fetchFn: async () => ({ ok: false, status: 401 }) });
  await assert.rejects(bad.tasks("9"), (e) => /401/.test(e.message) && !/KEY/.test(e.message));
});
