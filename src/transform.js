// Runs on TRMNL Serverless (Node 20, 5 second limit). Reads Freedcamp, never writes.
const crypto = require("crypto");

const API = "https://freedcamp.com/api/v1";
const TIMEOUT_MS = 4300;
const PAGE_SIZE = 200;
const MAX_PAGES = 5;
const DONE = 1;
const IN_PROGRESS = 2;
const HIGH = 3;
const MAX_ROWS = 14;
const MAX_TODAY = 8;
const TITLE_MAX = 80;

/** An error whose message is meant for the person looking at the screen. */
class UserError extends Error {}

function createApi(apiKey, apiSecret) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  return async function get(path, params = []) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const hash = crypto.createHmac("sha1", apiSecret).update(apiKey + timestamp).digest("hex");
    const query = new URLSearchParams([...params, ["api_key", apiKey], ["timestamp", timestamp], ["hash", hash]]);
    const res = await fetch(`${API}/${path}?${query}`, { signal });
    if (res.status === 401) throw new UserError("Freedcamp did not accept the API key and secret. Check both in this plugin's settings.");
    if (res.status === 400 || res.status === 403 || res.status === 404) throw new UserError("Freedcamp could not open that project. Check the project link in this plugin's settings.");
    if (!res.ok) throw new Error(`Freedcamp answered ${res.status}`);
    return (await res.json()).data || {};
  };
}

async function loadTasks(get, filters) {
  const byId = new Map();
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await get("tasks/", [...filters, ["limit", String(PAGE_SIZE)], ["offset", String(page * PAGE_SIZE)]]);
    for (const task of data.tasks || []) byId.set(String(task.id), task);
    if (!(data.meta && data.meta.has_more)) break;
  }
  return [...byId.values()];
}

/** Accepts a project link (https://freedcamp.com/view/123/tasks) or a bare ID. */
function projectId(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const match = text.match(/\/view\/(\d+)/) || text.match(/^(\d+)$/);
  if (!match) throw new UserError("That project link does not look right. Open the project in Freedcamp and copy the address from your browser.");
  return match[1];
}

function cleanTitle(title) {
  const text = String(title || "").replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
}

/** Date helpers in the viewer's time zone. */
function calendar(timeZone, now) {
  // TRMNL's Node only ships the en-US locale, so build YYYY-MM-DD from parts.
  const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayKey = (date) => {
    const parts = Object.fromEntries(format.formatToParts(date).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const today = dayKey(now);
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return {
    isDue: (ts) => Number(ts) > 0 && dayKey(new Date(ts * 1000)) <= today,
    label(ts) {
      if (!Number(ts)) return "";
      const day = dayKey(new Date(ts * 1000));
      if (day < today) return "Overdue";
      if (day === today) return "Today";
      if (day === tomorrow) return "Tomorrow";
      return new Date(ts * 1000).toLocaleDateString("en-US", { timeZone, month: "short", day: "numeric" });
    },
    updated: now.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" }),
  };
}

function byUrgency(a, b) {
  const started = (t) => (Number(t.status) === IN_PROGRESS ? 0 : 1);
  const due = (t) => Number(t.due_ts) || Number.MAX_SAFE_INTEGER;
  return started(a) - started(b) || Number(b.priority) - Number(a.priority) || due(a) - due(b) || Number(a.order) - Number(b.order);
}

function summarize(all, source, cal) {
  const open = all.filter((t) => Number(t.status) !== DONE);
  // A task with open subtasks is a heading: show its subtasks, not the task itself.
  const parents = new Set(open.map((t) => String(t.h_parent_id || "")).filter(Boolean));
  const tasks = open.filter((t) => !parents.has(String(t.id)));
  const headings = new Set(open.filter((t) => /^\W*do today\W*$/i.test(t.title)).map((t) => String(t.id)));
  const isToday = (t) => headings.has(String(t.h_parent_id || "")) || cal.isDue(t.due_ts);
  const today = tasks.filter(isToday).sort(byUrgency);
  const next = tasks.filter((t) => !isToday(t)).sort(byUrgency);
  const shownToday = today.slice(0, next.length ? MAX_TODAY : MAX_ROWS);
  const row = (t) => ({ title: cleanTitle(t.title), high: Number(t.priority) === HIGH, started: Number(t.status) === IN_PROGRESS, due: cal.label(t.due_ts) });
  return {
    error: "",
    source,
    updated: cal.updated,
    today: shownToday.map(row),
    next: next.slice(0, MAX_ROWS - shownToday.length).map(row),
    stats: {
      open: tasks.length,
      today: today.length,
      high: tasks.filter((t) => Number(t.priority) === HIGH).length,
      overdue: tasks.filter((t) => cal.label(t.due_ts) === "Overdue").length,
    },
  };
}

/** Sample tasks for the public recipe page. */
function demo(cal, now) {
  let id = 0;
  const task = (title, priority = 0, status = 0, days = null) => ({ id: ++id, order: id, title, priority, status, due_ts: days === null ? 0 : now.getTime() / 1000 + days * 86400 });
  return summarize([
    task("Finalize homepage hero copy", 3, 2, 0), task("Send launch email draft to legal", 3, 0, -1),
    task("Review pricing page with design team", 2, 0, 0), task("Approve the social media calendar", 0, 0, 0),
    task("Prep demo for the team all-hands", 2, 2, 1), task("QA mobile checkout on iOS and Android", 3, 0, 1),
    task("Record product walkthrough video", 2, 0, 3), task("Update help center articles", 0, 0, 4),
    task("Write release notes", 0, 0, 8), task("Collect customer quotes for the case study"),
    task("Plan the webinar series"), task("Refresh onboarding emails"), task("Book the photo shoot"), task("Update the press kit"),
  ], "Product Launch", cal);
}

async function run(input) {
  const trmnl = input.trmnl || {};
  const fields = (trmnl.plugin_settings && trmnl.plugin_settings.custom_fields_values) || {};
  const now = new Date();
  const cal = calendar((trmnl.user && trmnl.user.time_zone_iana) || "UTC", now);
  const apiKey = String(fields.api_key || "").trim();
  const apiSecret = String(fields.api_secret || "").trim();
  if (!apiKey || apiKey === "demo") return demo(cal, now);

  try {
    if (!apiSecret) throw new UserError("Add your Freedcamp API secret in this plugin's settings.");
    const get = createApi(apiKey, apiSecret);
    const id = projectId(fields.project);
    if (!id) {
      const { user_id: userId } = await get("sessions/current");
      if (!userId) throw new Error("no user in session");
      const mine = await loadTasks(get, [["assigned_to_id[]", String(userId)], ["status[]", "0"], ["status[]", "2"]]);
      return summarize(mine, "My tasks", cal);
    }
    const [project, all] = await Promise.all([get(`projects/${id}`), loadTasks(get, [["project_id", id]])]);
    const name = String(((project.projects || [])[0] || {}).project_name || "Tasks");
    const list = String(fields.task_list || "").trim();
    if (!list) return summarize(all, name, cal);
    const inList = all.filter((t) => String(t.list_title || "").trim().toLowerCase() === list.toLowerCase());
    if (!inList.length) throw new UserError(`No task list named "${list}" with tasks in ${name}. Check the spelling in this plugin's settings.`);
    return summarize(inList, `${name}: ${list}`, cal);
  } catch (error) {
    // Keep the last good screen when Freedcamp is slow or down.
    const last = trmnl.previous_merge_variables;
    if (!(error instanceof UserError) && last && last.stats && !last.error) {
      const { source, updated, today, next, stats } = last;
      return { error: "", source, updated, today, next, stats };
    }
    const message = error instanceof UserError ? error.message : "Freedcamp did not answer in time. This screen will try again by itself.";
    return { error: message, source: "", updated: cal.updated, today: [], next: [], stats: { open: 0, today: 0, high: 0, overdue: 0 } };
  }
}
