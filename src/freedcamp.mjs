import { createHmac } from "node:crypto";

const API = "https://freedcamp.com/api/v1";
const PAGE_SIZE = 200;
const MAX_PAGES = 25;

/**
 * Read-only Freedcamp client for a secured API key.
 * @param {{apiKey: string, apiSecret: string, fetchFn?: typeof fetch}} options
 */
export function createClient({ apiKey, apiSecret, fetchFn = fetch }) {
  /** Signed GET. Errors never include the URL, because it holds the API key. */
  async function get(path, params = {}) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const hash = createHmac("sha1", apiSecret).update(apiKey + timestamp).digest("hex");
    const query = new URLSearchParams({ ...params, api_key: apiKey, timestamp, hash });
    const res = await fetchFn(`${API}/${path}?${query}`);
    if (!res.ok) throw new Error(`Freedcamp answered ${res.status} for ${path}. Check your API key, secret and IDs.`);
    return (await res.json()).data || {};
  }

  return {
    projects: async () => (await get("projects")).projects || [],
    project: async (id) => (await get(`projects/${id}`)).projects?.[0] || null,
    taskLists: async (projectId) => (await get("lists/2", { project_id: projectId })).lists || [],
    /** Every task in a project, without duplicates. */
    async tasks(projectId) {
      const byId = new Map();
      for (let page = 0; page < MAX_PAGES; page++) {
        const data = await get("tasks/", { project_id: projectId, limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
        for (const task of data.tasks || []) byId.set(String(task.id), task);
        if (!data.meta?.has_more) break;
      }
      return [...byId.values()];
    },
  };
}
