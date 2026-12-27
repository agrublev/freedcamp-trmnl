#!/usr/bin/env node
// Sends your open Freedcamp tasks to a TRMNL private plugin.
//   node push.mjs             send your tasks
//   node push.mjs --dry-run   print the data, send nothing
//   node push.mjs --demo      send sample tasks
//   node push.mjs --lists     show your project and list IDs
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "./src/freedcamp.mjs";
import { summarize } from "./src/summarize.mjs";
import { demoData } from "./src/demo.mjs";

const flags = new Set(process.argv.slice(2));

function loadEnv() {
  const file = fileURLToPath(new URL(".env", import.meta.url));
  if (existsSync(file)) process.loadEnvFile(file);
  if (!process.env.TZ) delete process.env.TZ; // an empty TZ would mean UTC
}

function need(name) {
  const value = (process.env[name] || "").trim();
  if (!value) throw new Error(`${name} is missing. Add it to .env (see .env.example).`);
  return value;
}

const client = () => createClient({ apiKey: need("FREEDCAMP_API_KEY"), apiSecret: need("FREEDCAMP_API_SECRET") });

async function printLists() {
  const api = client();
  const projectId = (process.env.FREEDCAMP_PROJECT_ID || "").trim();
  if (!projectId) {
    for (const p of await api.projects()) console.log(`${p.project_id ?? p.id}\t${p.project_name}`);
    console.log("\nPut one ID in FREEDCAMP_PROJECT_ID, then run this again to see its task lists.");
    return;
  }
  for (const l of await api.taskLists(projectId)) console.log(`${l.id}\t${l.title}`);
}

async function loadTasks() {
  const api = client();
  const projectId = need("FREEDCAMP_PROJECT_ID");
  const [project, tasks] = await Promise.all([api.project(projectId), api.tasks(projectId)]);
  return summarize(tasks, { projectName: project?.project_name || "Tasks", listId: (process.env.FREEDCAMP_LIST_ID || "").trim() });
}

async function send(variables) {
  const res = await fetch(need("TRMNL_WEBHOOK_URL"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ merge_variables: variables }),
  });
  // TRMNL echoes the tasks back, so log only the status: Action logs can be public.
  if (!res.ok) throw new Error(`TRMNL answered ${res.status}. ${{ 404: "Check the Webhook URL.", 422: "Too much data.", 429: "Sending too often: the limit is 12 per hour." }[res.status] || ""}`);
  console.log(`${new Date().toISOString()} sent to TRMNL (${res.status})`);
}

async function main() {
  loadEnv();
  if (flags.has("--lists")) return printLists();
  const now = new Date();
  const variables = {
    ...(flags.has("--demo") ? demoData(now) : await loadTasks()),
    date: now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
    updated: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  };
  if (flags.has("--dry-run")) return console.log(JSON.stringify({ merge_variables: variables }, null, 2));
  return send(variables);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
