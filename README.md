# ccusage Web Dashboard

A local web dashboard that charts daily, per-project token usage and cost of Claude Code, Codex and other AI coding agents, powered by ccusage.

This project turns the command-line reports of [ccusage](https://github.com/ccusage/ccusage) into a web page you can click through and filter. It runs on your own computer and reads the usage logs each agent keeps locally. There is no account to sign in to, and your usage data is never uploaded anywhere. The interface uses a Material Design 3 dark theme and is available in English and Traditional Chinese.

![Overview](screenshots/overview.png)

<table>
  <tr>
    <td width="50%"><img src="screenshots/projects.png" alt="Projects"><br><b>Projects</b></td>
    <td width="50%"><img src="screenshots/project-detail.png" alt="Project detail"><br><b>Project detail</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/matrix.png" alt="Day × Project"><br><b>Day × Project</b></td>
    <td><img src="screenshots/agents.png" alt="Agents"><br><b>Agents</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/sessions.png" alt="Sessions"><br><b>Sessions</b></td>
    <td><img src="screenshots/session-detail.png" alt="Session details"><br><b>Session details</b></td>
  </tr>
  <tr>
    <td><img src="screenshots/blocks.png" alt="Billing blocks"><br><b>Billing blocks</b></td>
    <td><img src="screenshots/settings.png" alt="Settings"><br><b>Settings</b></td>
  </tr>
</table>

<sub>Screenshots show generated demo data.</sub>

## Features

- **Overview**: total cost, total tokens, active days, cost per active day and cache hit rate, each compared with the previous period of the same length. Below that are daily usage stacked by project, a usage calendar, each agent's and each model's share, and a project ranking.
- **Projects**: every project as a card or a table row, with its recent trend. A project's page shows its daily usage by model, token mix, usage per model and per agent, and its sessions.
- **Day × Project**: a heatmap with one row per project and one column per day, plus a table with one row per day and project.
- **Agents**: each agent's share of cost, cost per million tokens, top model and daily usage, plus an agent × model table.
- **Sessions**: Claude Code sessions. Select a row to open a side panel with cost per model and a chart of the context size of every request.
- **Billing blocks**: Claude's 5-hour billing blocks. The active block shows its burn rate, its projected total and how it compares with your largest block so far. A timeline and a table list every block.
- **Settings**: change the timezone, cost mode, pricing source, cache duration and project display names in the browser. Changes apply at once, with no restart.

Every page shares one filter row: date range, agents, projects, models, and a Cost / Tokens switch. Filters live in the URL, so you can bookmark or share a view. Every chart can switch to a table, and tables can be sorted, searched and exported as CSV.

## Supported agents

The dashboard shows every agent ccusage supports, about 20 in all, including Claude Code, Codex, Gemini CLI, OpenCode, Amp and GitHub Copilot CLI.

How finely usage can be broken down depends on the agent:

| Agent | Split by project | How |
|---|---|---|
| Claude Code | ✅ | From ccusage's report grouped by project folder |
| Codex | ✅ | From the working directory (`cwd`) recorded in each Codex session file |
| Other agents | — | Only daily totals per model are available; project views list them as "(unattributed)" |

**A project is a folder.** Claude Code and Codex usage in the same folder is merged into one project, and the agent becomes one dimension of that project.

## Getting started

### Option 1: Docker (recommended)

Requires Docker and Docker Compose.

```bash
git clone https://github.com/SN-Koarashi/ccusage-web-ui.git
cd ccusage-web-ui
cp .env.example .env    # set HOST_UID / HOST_GID to the output of `id -u` / `id -g`
docker compose up -d --build
```

Then open <http://localhost:3077>.

How the container is set up:

- **Local access by default**: the port is published on `127.0.0.1` only. To also open it to your local network, set `CCUSAGE_WEB_LAN_IP` to your computer's LAN address (for example `192.168.1.20`; see `ip -4 addr`). It is then published on that address too, and on no other interface. Read [Security and privacy](#security-and-privacy) first.
- **Reading your usage data**: your home folder is mounted **read-only** at the same path as on the host, so ccusage finds every agent's data in its default location.
  - Agent folders are not mounted one by one: Docker would create any missing folder on the host as an empty, root-owned folder, which can break that agent if you install it later.
- **Runs as you**: the container runs as `HOST_UID:HOST_GID`, so it can read files only you can read.
- **Hardening**: the container's file system is read-only, all Linux capabilities are dropped, and `no-new-privileges` is set.
- **Writable storage**: only the `ccusage-web-data` volume, which holds the settings saved from the Settings page and ccusage's pricing cache.

Common commands:

```bash
docker compose logs -f           # follow the logs
docker compose ps                # check the health status
docker compose up -d --build     # rebuild after updating the code
docker compose down              # stop (settings are kept)
docker compose down -v           # stop and delete the settings
```

### Option 2: Node.js

Requires Node.js 22 or later.

```bash
git clone https://github.com/SN-Koarashi/ccusage-web-ui.git
cd ccusage-web-ui
npm install
npm run build
npm start          # http://127.0.0.1:3000
```

- **Local only by default**: `npm start` listens on `127.0.0.1` only. Next.js itself would listen on every network interface.
- **Harmless warning**: on start, Next.js prints `"next start" does not work with "output: standalone"`. You can ignore it; the app works normally. That setting keeps the Docker image small.
- **Development**: use `npm run dev` instead.

ccusage is a dependency of this project, so there is nothing else to install. npm installs the ccusage binary for your operating system and CPU (Linux, macOS or Windows; x64 or arm64).

## Configuration

Settings come from two places. The second one wins:

1. **Environment variables** are the defaults. Put them in `.env.local` when running with Node.js, or in `.env` when using Docker.
2. **The Settings page** saves values to `DATA_DIR/settings.json`. They override the matching environment variables and apply without a restart. The page marks every field that differs from its default and can reset it in one click.

| Variable | Default | Description |
|---|---|---|
| `CCUSAGE_TIMEZONE` | `TZ`, then the system timezone | IANA timezone used to group usage into days, e.g. `Asia/Taipei` |
| `CCUSAGE_MODE` | `auto` | How Claude costs are computed. `auto`: use the recorded cost when there is one, otherwise compute it from prices; `calculate`: always compute from prices; `display`: only use recorded costs |
| `CCUSAGE_OFFLINE` | `false` | When `true`, use the price table bundled with ccusage instead of fetching current prices online |
| `CACHE_TTL_SECONDS` | `60` | How long data is cached. After that, the cached data is still returned while ccusage runs again in the background |
| `CCUSAGE_TIMEOUT_SECONDS` | `120` | Time limit for one ccusage run |
| `PROJECT_ALIASES` | (empty) | Project display names as `folderKey=Name`, comma separated, e.g. `-home-me-repo-foo=Foo` |
| `CCUSAGE_BIN` | (empty) | Path to a ccusage executable; empty uses the one in `node_modules` |
| `DATA_DIR` | `./.data` | Where the Settings page saves its file |
| `PEERS` | (empty) | Other copies of this dashboard to merge in, and to let pull this one: `[name=]host:port`, comma separated or a JSON array, e.g. `office=192.168.1.20:3077,192.168.1.21:3077`. See [Merging other machines](#merging-other-machines) |

Used by Docker Compose only:

| Variable | Default | Description |
|---|---|---|
| `HOST_UID` / `HOST_GID` | `1000` | User and group the container runs as; set them to the output of `id -u` / `id -g`. The name is not `UID` because bash makes that variable read-only |
| `CCUSAGE_WEB_PORT` | `3077` | Port on the host |
| `CCUSAGE_WEB_LAN_IP` | (empty) | Also publish the port on this LAN address of the host, e.g. `192.168.1.20`. Empty: `127.0.0.1` only |
| `TZ` | `Asia/Taipei` | Container timezone, also the default for `CCUSAGE_TIMEZONE` |

Project names are generated automatically by removing the path prefix that all projects share. To change a name, give the project an alias on the Settings page.

### Merging other machines

If you use coding agents on several computers, run this dashboard on each one and list the others in `PEERS`. Every dashboard then shows the usage of all of them together.

Each `PEERS` entry works both ways, so **both sides must list each other**:

- This dashboard pulls the listed dashboard's data from `GET /api/peer/snapshot` and merges it in.
- The listed host may pull this dashboard's data. `/api/peer/*` answers only this machine itself and the hosts in its `PEERS` (others get `403`); the port is ignored for this check, and host names are resolved through DNS.

```bash
# On 192.168.1.20                    # On 192.168.1.21
PEERS=laptop=192.168.1.21:3077       PEERS=desktop=192.168.1.20:3077
```

- **Reachable from the network**: each dashboard must listen on its LAN address. With Docker, set `CCUSAGE_WEB_LAN_IP`. With Node.js, run `npx next start -H 0.0.0.0 -p 3077` instead of `npm start`.
- **Addresses**: `host:port` uses http, and the port defaults to `3077` when it is left out. Full URLs such as `https://ccusage.lan/` also work.
- **No double counting**: `/api/peer/snapshot` returns only the machine's own data, never what it pulled from its peers. Two dashboards can pull each other, and a dashboard that lists its own address ignores that entry.
- **How data is merged**: a project is a folder, so the same folder path on two machines counts as one project, and this machine's aliases also apply to the folders of its peers. Sessions and billing blocks stay per machine, and their tables gain a **Machine** column.
- **Caching**: each peer is cached with the same TTL as the local data, and refreshed in the background after it. The first load never waits for a peer: its data appears a few seconds later. The refresh button makes each peer run ccusage again. If a peer cannot be reached, its last data is kept and retried later. The Settings page shows each peer's status and error.
- **Each machine's own settings**: a peer's data uses that peer's timezone and cost mode.
- **Version**: update all of the dashboards together. A peer whose API version differs is reported on the Settings page and left out.

## How it works

```
Each agent's local logs (~/.claude, ~/.codex, …)
        │  ccusage (run as a child process, JSON output)
        ▼
Next.js server: normalizes the reports into a table of day × agent × project × model, and caches it
        │  /api/usage and other APIs
        ▼
Browser: aggregates by the current filters and draws charts and tables
```

- Each time the server loads data, it runs several ccusage reports together: Claude's daily report by project, the daily report of all agents, and Claude's sessions and billing blocks. The results are combined into one snapshot cached in memory.
- How Codex usage is assigned to projects: for each day with Codex usage, the server asks ccusage for each session's usage on that day, then maps each session to a project through the working directory in its session file.
  - Every day and model is checked against ccusage's daily total, and anything that does not match goes to "(unattributed)".
  - The dashboard's totals therefore always equal ccusage's.
- Filtering and aggregation happen in the browser, so changing filters does not reload data.
- ccusage's telemetry is always turned off when the dashboard runs it (`CCUSAGE_TELEMETRY_DISABLED=1`).

## API

All endpoints are meant for local use and return JSON.

| Endpoint | Description |
|---|---|
| `GET /api/usage?since=YYYY-MM-DD&until=YYYY-MM-DD&refresh=1` | The usage table (one row per day × agent × project × model) and the project list. `refresh=1` skips the cache and runs ccusage again |
| `GET /api/sessions?since=…&until=…` | Claude Code sessions that overlap the range |
| `GET /api/sessions/<id>` | Token counts of every request in one session |
| `GET /api/blocks` | Claude's 5-hour billing blocks, with the active block's burn rate and projection |
| `GET /api/settings` | The settings in effect, their defaults and where they are saved |
| `PUT /api/settings` | Save settings. Send a JSON patch; set a field to `null` to reset it to its default |
| `GET /api/health` | Checks that ccusage runs and returns its version |
| `GET /api/peer/snapshot?refresh=1` | For other dashboards (`PEERS`): this machine's whole snapshot (usage table, projects, sessions and blocks). It holds only this machine's data and comes from the same cache. Only loopback and the hosts in `PEERS` are let in |
| `GET /api/peer/sessions/<id>` | For other dashboards: every request in one of this machine's sessions |

`/api/usage`, `/api/sessions` and `/api/blocks` include the data of every peer in `PEERS`. `/api/usage` also lists each peer's status in `peers`.

## Security and privacy

- **No login**: by default, both the Docker setup and `npm start` listen on `127.0.0.1` only. If you set `CCUSAGE_WEB_LAN_IP`, anyone on that network can view your usage and change the dashboard's settings, so only do it on a network you trust. Never expose the dashboard to the internet.
- **Your data stays local**: usage data is read and shown only on your computer. The only outgoing connection is ccusage fetching model prices; set `CCUSAGE_OFFLINE=true` to make none at all. The exception is `PEERS`: then your usage is also sent, over plain http unless you give an https URL, to the dashboards you list there.
- **Peer access is an address check, not a login**: `/api/peer/*` trusts the client address that Next.js records (`X-Forwarded-For`). A client on the network can claim another address, but it could already read the same data from the dashboard's other APIs. `PEERS` adds no protection beyond what `CCUSAGE_WEB_LAN_IP` already exposes.
- **Other websites cannot change your settings**: the settings API accepts only JSON requests sent from the dashboard itself, so another site cannot change them through your browser.
- **Only the needed field is read**: from Codex session files, the dashboard reads the working directory (`cwd`) and nothing else, not your conversations.

## Known limitations

- Only Claude Code and Codex usage can be split by project; other agents' usage is listed as "(unattributed)".
- Sessions are available for Claude Code only.
- Session details have no per-request cost, because ccusage does not provide one; they show tokens and context size only.
- Billing blocks are estimated by ccusage from local logs: each block starts on the hour and lasts 5 hours. Claude's own display is the authority on when your limit actually resets.
- Claude Code stores project folder names encoded (every symbol in the path becomes `-`), so the original path cannot be recovered. Codex projects show their real path.

## Development

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server (`output: standalone`; `npm start` listens on `127.0.0.1`) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates route types, then runs `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run gen:tokens` | Regenerates the Material 3 color tokens from a seed color (requires Bun), e.g. `npm run gen:tokens -- '#6750A4'` |

### Tech stack

- **Framework**: [Next.js](https://nextjs.org/) 16 (App Router) with TypeScript and React 19
- **UI**: [Material UI](https://mui.com/) 9, themed as Material Design 3 dark; tables use MUI X Data Grid
- **Charts**: [Apache ECharts](https://echarts.apache.org/) 6
- **Data fetching**: [TanStack Query](https://tanstack.com/query) 5
- **Translations**: [next-intl](https://next-intl.dev/), English and Traditional Chinese
- **Data source**: [ccusage](https://github.com/ccusage/ccusage), pinned to 20.1.3. Check that its JSON output has not changed before upgrading.

### Project structure

```
messages/                 UI text (en.json, zh-TW.json)
scripts/                  Script that generates the Material 3 color tokens
src/
  app/[locale]/           Pages (Overview, Projects, Day × Project, Agents, Sessions, Billing blocks, Settings)
  app/api/                API route handlers
  components/             Page and chart components
  i18n/                   next-intl routing and configuration
  lib/                    Shared by server and browser: types, filters, aggregation, formatting, chart colors
  server/ccusage/         Running ccusage, normalizing its reports, Codex project mapping, caching
  server/                 Reading and saving settings
  theme/                  MUI theme and Material 3 color tokens
  proxy.ts                Locale routing (middleware in Next.js 16)
Dockerfile
docker-compose.yml
```

## Acknowledgements

All usage data comes from [ccusage](https://github.com/ccusage/ccusage); this project is a web interface for it.

## License

[MIT](LICENSE)
