# Freedcamp tasks on TRMNL

Show the open tasks of a Freedcamp project on a [TRMNL](https://trmnl.com) e-ink display.

![Freedcamp tasks on a TRMNL screen](docs/screenshot.png)

A small script reads your tasks and sends them to your TRMNL. It never changes anything in Freedcamp, and it has no dependencies to install.

## What you need

- A TRMNL with the Developer add-on (private plugins need it)
- A Freedcamp account
- Either a free GitHub account, or a computer that stays on with Node.js 20.12 or newer

## 1. Create the TRMNL plugin

1. In TRMNL, go to **Plugins > Private Plugin** and add a new one.
2. Set **Strategy** to **Webhook** and save.
3. Open the markup editor, paste in [`markup/full.liquid`](markup/full.liquid) as the full-screen markup, and save.
4. Copy the **Webhook URL** from the plugin's settings.
5. Add the plugin to your device's playlist.

## 2. Get your Freedcamp key and IDs

1. In Freedcamp, open **My Account > Integrations/API** and create a key that is **secured with an API secret**.
2. Download this repository, copy `.env.example` to `.env`, and fill in the key, the secret and the Webhook URL.
3. Run `npm run lists` to see your project IDs. Put one in `FREEDCAMP_PROJECT_ID`.
4. Optional: run it again to see that project's task lists, and put one in `FREEDCAMP_LIST_ID`. Leave it empty to show the whole project.
5. Set `TZ` to your time zone, such as `America/New_York`.

Try it:

```bash
npm run demo    # sends sample tasks
npm run push    # sends your tasks
```

## 3. Keep it updated

### Option A: GitHub Actions (no computer needed)

1. Click **Use this template > Create a new repository** and make it **private**.
2. In **Settings > Secrets and variables > Actions**, add these **secrets**: `FREEDCAMP_API_KEY`, `FREEDCAMP_API_SECRET`, `TRMNL_WEBHOOK_URL`.
3. On the **Variables** tab, add `FREEDCAMP_PROJECT_ID` and `TZ`, plus `FREEDCAMP_LIST_ID` if you use one.
4. Open **Actions > Update TRMNL > Run workflow** to test it.

It then runs about every 30 minutes. GitHub can start scheduled runs late.

### Option B: your own Mac or Linux computer

Run `crontab -e` and add this line with your own paths (`which node` shows the first one):

```
*/15 * * * * /usr/local/bin/node /path/to/freedcamp-trmnl/push.mjs
```

TRMNL accepts up to 12 updates an hour.

## What the screen shows

- **Do today:** tasks that are due today or overdue, plus the subtasks of any task named "Do today".
- **Up next:** everything else. Tasks in progress come first, then high priority, then the nearest due date.
- A half-filled box means the task is in progress.

Tasks with open subtasks act as headings, so you see the subtasks instead.

## Privacy

Your API key and secret stay in `.env` or in your GitHub secrets. Only the data on the screen goes to TRMNL: project and list names, task titles, priorities, due dates and counts. Never commit `.env`.

## Problems

| Message | Fix |
| --- | --- |
| `Freedcamp answered 401` | Check the key and secret, and that your computer's clock is right |
| `TRMNL answered 404` | Copy the Webhook URL again |
| `TRMNL answered 429` | Send less often |
| Screen is behind | TRMNL redraws on its own schedule, often every 15 minutes |

## License

MIT
