const DONE = 1;
const IN_PROGRESS = 2;
const HIGH = 3;
const MAX_ROWS = 11;
const MAX_TODAY = 7;
const TITLE_MAX = 68;

/** Local midnight, `days` away from `now`, in Unix seconds. */
function midnight(now, days = 0) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime() / 1000;
}

/** Remove emoji and links (e-ink shows them badly) and shorten long titles. */
export function cleanTitle(title) {
  const text = String(title || "")
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
}

/** "Overdue", "Today", "Tomorrow", "Dec 29", or "" without a due date. */
export function dueLabel(dueTs, now = new Date()) {
  const due = Number(dueTs);
  if (!due) return "";
  if (due < midnight(now)) return "Overdue";
  if (due < midnight(now, 1)) return "Today";
  if (due < midnight(now, 2)) return "Tomorrow";
  return new Date(due * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** In progress first, then high priority, then earliest due date, then list order. */
function byUrgency(a, b) {
  const started = (t) => (Number(t.status) === IN_PROGRESS ? 0 : 1);
  const due = (t) => Number(t.due_ts) || Number.MAX_SAFE_INTEGER;
  return started(a) - started(b)
    || Number(b.priority) - Number(a.priority)
    || due(a) - due(b)
    || Number(a.order) - Number(b.order);
}

/**
 * Turn raw Freedcamp tasks into the variables the TRMNL markup uses.
 * "Do today" holds tasks due today or overdue, plus subtasks of a task named "Do today".
 * @param {object[]} allTasks
 * @param {{projectName: string, listId?: string, now?: Date}} options
 */
export function summarize(allTasks, { projectName, listId = "", now = new Date() }) {
  const scoped = listId ? allTasks.filter((t) => String(t.list_id) === String(listId)) : allTasks;
  const open = scoped.filter((t) => Number(t.status) !== DONE);

  // A task with open subtasks is a heading: show its subtasks, not the task itself.
  const parentIds = new Set(open.map((t) => String(t.h_parent_id || "")).filter(Boolean));
  const tasks = open.filter((t) => !parentIds.has(String(t.id)));
  const todayHeadings = new Set(open.filter((t) => /^\W*do today\W*$/i.test(t.title)).map((t) => String(t.id)));

  const isToday = (t) => todayHeadings.has(String(t.h_parent_id || ""))
    || (Number(t.due_ts) > 0 && Number(t.due_ts) < midnight(now, 1));
  const today = tasks.filter(isToday).sort(byUrgency);
  const next = tasks.filter((t) => !isToday(t)).sort(byUrgency);

  const shownToday = today.slice(0, next.length ? MAX_TODAY : MAX_ROWS);
  const shownNext = next.slice(0, MAX_ROWS - shownToday.length);
  const row = (t) => ({
    title: cleanTitle(t.title),
    priority: Number(t.priority) || 0,
    started: Number(t.status) === IN_PROGRESS,
    due: dueLabel(t.due_ts, now),
  });

  return {
    project: projectName,
    list: listId ? String(scoped[0]?.list_title || "") : "",
    sections: [
      { name: "DO TODAY", tasks: shownToday.map(row) },
      { name: "UP NEXT", tasks: shownNext.map(row) },
    ].filter((s) => s.tasks.length),
    more: tasks.length - shownToday.length - shownNext.length,
    stats: {
      open: tasks.length,
      today: today.length,
      high: tasks.filter((t) => Number(t.priority) === HIGH).length,
      overdue: tasks.filter((t) => dueLabel(t.due_ts, now) === "Overdue").length,
    },
  };
}
