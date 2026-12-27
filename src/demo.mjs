import { dueLabel } from "./summarize.mjs";

/** Sample tasks for trying the layout or taking photos. Dates follow the real calendar. */
export function demoData(now = new Date()) {
  const row = (title, priority = 0, started = false, days = null) => {
    const due = days === null ? 0 : new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime() / 1000;
    return { title, priority, started, due: dueLabel(due, now) };
  };
  return {
    project: "Product Launch",
    list: "Sprint 14",
    sections: [
      { name: "DO TODAY", tasks: [
        row("Finalize homepage hero copy", 3, true, 0),
        row("Send launch email draft to legal", 3, false, -1),
        row("Review pricing page with design team", 2, false, 0),
        row("Approve the social media calendar", 0, false, 0),
      ] },
      { name: "UP NEXT", tasks: [
        row("Prep demo for the team all-hands", 2, true, 1),
        row("QA mobile checkout flow on iOS and Android", 3, false, 1),
        row("Record product walkthrough video", 2, false, 3),
        row("Update help center articles for v4.2", 0, false, 4),
        row("Write release notes for v4.2", 0, false, 8),
        row("Collect customer quotes for the case study"),
        row("Plan the webinar series"),
      ] },
    ],
    more: 27,
    stats: { open: 38, today: 4, high: 4, overdue: 1 },
  };
}
