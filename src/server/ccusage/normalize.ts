import { buildProjectNames, folderKey } from "@/server/ccusage/projectName";
import {
  UNATTRIBUTED,
  type BlockInfo,
  type Fact,
  type ProjectInfo,
  type SessionInfo,
  type SessionRequest,
} from "@/lib/usage/types";

/* ---------- Shapes printed by ccusage 20.x (only the fields we read) ---------- */

interface ModelBreakdown {
  modelName: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheCreationTokens?: number;
  cacheReadTokens?: number;
  reasoningOutputTokens?: number;
  cost?: number;
}

interface UsageRow {
  inputTokens?: number;
  outputTokens?: number;
  cacheCreationTokens?: number;
  cacheReadTokens?: number;
  reasoningOutputTokens?: number;
  totalCost?: number;
  modelBreakdowns?: ModelBreakdown[];
  modelsUsed?: string[];
}

/** `ccusage claude daily --json --instances --breakdown` */
export interface ClaudeInstancesReport {
  /** Present when there is data. */
  projects?: Record<string, (UsageRow & { date: string })[]>;
  /** Printed instead of `projects` when there is no Claude data at all. */
  daily?: (UsageRow & { date: string })[];
}

/** `ccusage daily --json --by-agent` */
export interface UnifiedDailyReport {
  daily: { period: string; agents?: (UsageRow & { agent: string })[] }[];
}

/** `ccusage claude session --json --breakdown` */
export interface ClaudeSessionsReport {
  sessions?: (UsageRow & {
    sessionId: string;
    projectPath: string;
    firstActivity?: string;
    lastActivity: string;
    totalTokens?: number;
  })[];
}

/** `ccusage claude blocks --json` */
export interface ClaudeBlocksReport {
  blocks?: {
    id: string;
    startTime: string;
    endTime: string;
    actualEndTime: string | null;
    isActive: boolean;
    isGap: boolean;
    entries: number;
    tokenCounts?: {
      inputTokens?: number;
      outputTokens?: number;
      cacheCreationInputTokens?: number;
      cacheReadInputTokens?: number;
    };
    totalTokens?: number;
    costUSD?: number;
    models?: string[];
    burnRate: { costPerHour: number; tokensPerMinute: number } | null;
    projection: { remainingMinutes: number; totalCost: number; totalTokens: number } | null;
  }[];
}

/** `ccusage claude session --id <id> --json` */
export interface ClaudeSessionDetailReport {
  sessionId?: string;
  entries?: {
    timestamp: string;
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    cacheCreationTokens?: number;
    cacheReadTokens?: number;
  }[];
}

/* ---------- Normalization ---------- */

const UNKNOWN_MODEL = "unknown";

function n(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Split one ccusage row into one fact per model. Rows without a model
 * breakdown become a single fact so their totals are not lost.
 */
function rowFacts(
  row: UsageRow,
  base: Pick<Fact, "date" | "agent" | "projectId">,
): Fact[] {
  const breakdowns = row.modelBreakdowns ?? [];
  const parts: ModelBreakdown[] =
    breakdowns.length > 0
      ? breakdowns
      : [
          {
            modelName: row.modelsUsed?.[0] ?? UNKNOWN_MODEL,
            inputTokens: row.inputTokens,
            outputTokens: row.outputTokens,
            cacheCreationTokens: row.cacheCreationTokens,
            cacheReadTokens: row.cacheReadTokens,
            reasoningOutputTokens: row.reasoningOutputTokens,
            cost: row.totalCost,
          },
        ];

  const facts: Fact[] = [];
  for (const m of parts) {
    const fact: Fact = {
      ...base,
      model: m.modelName || UNKNOWN_MODEL,
      input: n(m.inputTokens),
      output: n(m.outputTokens),
      cacheCreate: n(m.cacheCreationTokens),
      cacheRead: n(m.cacheReadTokens),
      reasoning: n(m.reasoningOutputTokens),
      cost: n(m.cost),
    };
    const empty =
      fact.cost === 0 &&
      fact.input + fact.output + fact.cacheCreate + fact.cacheRead + fact.reasoning === 0;
    if (!empty) facts.push(fact);
  }
  return facts;
}

/** Project id of a folder, keyed as Claude Code keys it (see {@link folderKey}). */
export function folderProjectId(raw: string): string {
  return raw;
}

/** Project id for an agent's usage that no folder is known for. Folder keys never contain `:`. */
export function unattributedProjectId(agent: string): string {
  return `${agent}:${UNATTRIBUTED}`;
}

/** `ccusage codex session --json --since D --until D`: each session's usage on day D. */
export interface CodexSessionsReport {
  sessions?: {
    sessionId: string;
    /** Rollout file name without `.jsonl`. */
    sessionFile?: string;
    costUSD?: number;
    inputTokens?: number;
    outputTokens?: number;
    cacheCreationTokens?: number;
    cacheReadTokens?: number;
    models?: Record<
      string,
      { inputTokens?: number; outputTokens?: number; cacheCreationTokens?: number; cacheReadTokens?: number }
    >;
  }[];
}

export interface CodexAttribution {
  /** Date → that day's per-session report. Days missing here stay unattributed. */
  days: Map<string, CodexSessionsReport>;
  /** Rollout file name → folder the session ran in. */
  cwds: Map<string, string>;
}

export interface Normalized {
  facts: Fact[];
  projects: ProjectInfo[];
  agents: string[];
  models: string[];
}

const SUMMED = ["input", "output", "cacheCreate", "cacheRead", "reasoning", "cost"] as const;
/** Float noise allowed when sessions are subtracted from a day's total. */
const COST_EPSILON = 1e-6;

function tokensOf(f: Pick<Fact, "input" | "output" | "cacheCreate" | "cacheRead">): number {
  return f.input + f.output + f.cacheCreate + f.cacheRead;
}

/**
 * Split one day of Codex usage across folders by the sessions active that day.
 *
 * The unified report's row stays the source of truth: sessions are subtracted
 * from it per model and whatever is left (a session whose rollout file is
 * gone, say) stays unattributed, so the day's totals always equal ccusage's.
 * If the sessions ever claim more than the row, the whole day stays
 * unattributed. A session's cost covers all its models; one that used several
 * on the same day splits it by each model's average price that day.
 *
 * Reasoning tokens stay 0: Codex counts them inside output already.
 */
function codexDayFacts(
  date: string,
  row: UsageRow,
  report: CodexSessionsReport | undefined,
  cwds: Map<string, string>,
  paths: Map<string, string>,
): Fact[] {
  const agent = "codex";
  const dayFacts = rowFacts(row, { date, agent, projectId: unattributedProjectId(agent) });
  if (!report?.sessions?.length) return dayFacts;

  const dayByModel = new Map(dayFacts.map((f) => [f.model, f]));
  const price = (model: string) => {
    const f = dayByModel.get(model);
    const tokens = f ? tokensOf(f) : 0;
    return f && tokens > 0 ? f.cost / tokens : 0;
  };

  const attributed: Fact[] = [];
  const sessionPaths = new Map<string, string>();
  for (const s of report.sessions) {
    const cwd = cwds.get(s.sessionFile ?? s.sessionId.split("/").at(-1) ?? "");
    if (!cwd) continue;
    const raw = folderKey(cwd);
    sessionPaths.set(raw, cwd);

    const models = Object.entries(s.models ?? {});
    const parts = (
      models.length > 0
        ? models
        : [[row.modelsUsed?.[0] ?? UNKNOWN_MODEL, s] as const]
    ).map(([model, m]) => ({
      model: model || UNKNOWN_MODEL,
      input: n(m.inputTokens),
      output: n(m.outputTokens),
      cacheCreate: n(m.cacheCreationTokens),
      cacheRead: n(m.cacheReadTokens),
    }));
    let weights = parts.map((p) => tokensOf(p) * price(p.model));
    if (!weights.some((w) => w > 0)) weights = parts.map(tokensOf);
    const weightSum = weights.reduce((a, b) => a + b, 0);

    parts.forEach((p, i) => {
      attributed.push({
        ...p,
        date,
        agent,
        projectId: folderProjectId(raw),
        reasoning: 0,
        cost: weightSum > 0 ? (n(s.costUSD) * weights[i]) / weightSum : i === 0 ? n(s.costUSD) : 0,
      });
    });
  }

  const residual = new Map(dayFacts.map((f) => [f.model, { ...f }]));
  for (const f of attributed) {
    const r = residual.get(f.model);
    if (!r) return dayFacts;
    for (const k of SUMMED) r[k] -= f[k];
  }
  const out = attributed;
  for (const r of residual.values()) {
    if (SUMMED.some((k) => r[k] < (k === "cost" ? -COST_EPSILON : 0))) return dayFacts;
    if (Math.abs(r.cost) < COST_EPSILON) r.cost = 0;
    if (r.cost > 0 || tokensOf(r) > 0) out.push(r);
  }
  for (const [raw, cwd] of sessionPaths) paths.set(raw, cwd);
  return out;
}

/** Sum facts that share date, agent, project and model (several sessions, say). */
export function mergeFacts(facts: Fact[]): Fact[] {
  const merged = new Map<string, Fact>();
  for (const f of facts) {
    const key = `${f.date}\u0000${f.agent}\u0000${f.projectId}\u0000${f.model}`;
    const into = merged.get(key);
    if (!into) merged.set(key, { ...f });
    else for (const k of SUMMED) into[k] += f[k];
  }
  return [...merged.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.projectId.localeCompare(b.projectId) ||
      a.agent.localeCompare(b.agent) ||
      a.model.localeCompare(b.model),
  );
}

export function normalize(
  claude: ClaudeInstancesReport,
  unified: UnifiedDailyReport,
  aliases: Map<string, string>,
  codex?: CodexAttribution,
): Normalized {
  const raw: Fact[] = [];
  /** Folder key → real path, where an agent recorded one. */
  const paths = new Map<string, string>();

  // Claude: per folder, from the --instances report.
  for (const [key, rows] of Object.entries(claude.projects ?? {})) {
    const id = folderProjectId(key);
    for (const row of rows) {
      raw.push(...rowFacts(row, { date: row.date, agent: "claude", projectId: id }));
    }
  }

  // Every other agent, per day. Codex is split by folder through its session
  // files; the rest cannot be attributed yet. The unified report also
  // contains Claude: skip it, or Claude counts twice.
  for (const day of unified.daily ?? []) {
    for (const row of day.agents ?? []) {
      if (row.agent === "claude") continue;
      if (row.agent === "codex" && codex) {
        raw.push(...codexDayFacts(day.period, row, codex.days.get(day.period), codex.cwds, paths));
      } else {
        raw.push(...rowFacts(row, { date: day.period, agent: row.agent, projectId: unattributedProjectId(row.agent) }));
      }
    }
  }

  const facts = mergeFacts(raw);

  // Projects: every id with facts left (empty rows were dropped), its agents
  // ordered by cost.
  const agentCost = new Map<string, Map<string, number>>();
  const unattributedAgent = new Map<string, string>();
  for (const f of facts) {
    const costs = agentCost.get(f.projectId) ?? new Map<string, number>();
    costs.set(f.agent, (costs.get(f.agent) ?? 0) + f.cost);
    agentCost.set(f.projectId, costs);
    if (f.projectId === unattributedProjectId(f.agent)) unattributedAgent.set(f.projectId, f.agent);
  }
  const folders = [...agentCost.keys()].filter((id) => !unattributedAgent.has(id));
  const names = buildProjectNames(folders, aliases);

  const projects: ProjectInfo[] = [...agentCost].map(([id, costs]) => {
    const agents = [...costs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([a]) => a);
    return unattributedAgent.has(id)
      ? { id, agents, raw: UNATTRIBUTED, path: null, name: "", unattributed: true }
      : { id, agents, raw: id, path: paths.get(id) ?? null, name: names.get(id) ?? id, unattributed: false };
  });
  projects.sort(
    (a, b) =>
      Number(a.unattributed) - Number(b.unattributed) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );

  return {
    facts,
    projects,
    agents: [...new Set(facts.map((f) => f.agent))].sort(),
    models: [...new Set(facts.map((f) => f.model))].sort(),
  };
}

/** YYYY-MM-DD of an instant in a timezone. */
function dateIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function normalizeSessions(report: ClaudeSessionsReport, timeZone: string): SessionInfo[] {
  return (report.sessions ?? [])
    .map((s) => {
      const first = s.firstActivity ?? s.lastActivity;
      const input = n(s.inputTokens);
      const output = n(s.outputTokens);
      const cacheCreate = n(s.cacheCreationTokens);
      const cacheRead = n(s.cacheReadTokens);
      return {
        id: s.sessionId,
        agent: "claude",
        projectId: folderProjectId(s.projectPath),
        firstActivity: first,
        lastActivity: s.lastActivity,
        firstDate: dateIn(first, timeZone),
        lastDate: dateIn(s.lastActivity, timeZone),
        models: s.modelsUsed ?? s.modelBreakdowns?.map((m) => m.modelName) ?? [],
        modelBreakdown: (s.modelBreakdowns ?? [])
          .map((m) => ({
            model: m.modelName || UNKNOWN_MODEL,
            cost: n(m.cost),
            tokens: n(m.inputTokens) + n(m.outputTokens) + n(m.cacheCreationTokens) + n(m.cacheReadTokens),
          }))
          .sort((a, b) => b.cost - a.cost),
        input,
        output,
        cacheCreate,
        cacheRead,
        tokens: n(s.totalTokens) || input + output + cacheCreate + cacheRead,
        cost: n(s.totalCost),
      };
    })
    .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}

export function normalizeBlocks(report: ClaudeBlocksReport, timeZone: string): BlockInfo[] {
  return (report.blocks ?? [])
    .filter((b) => !b.isGap)
    .map((b) => {
      const t = b.tokenCounts ?? {};
      const input = n(t.inputTokens);
      const output = n(t.outputTokens);
      const cacheCreate = n(t.cacheCreationInputTokens);
      const cacheRead = n(t.cacheReadInputTokens);
      return {
        id: b.id,
        start: b.startTime,
        end: b.endTime,
        actualEnd: b.actualEndTime,
        startDate: dateIn(b.startTime, timeZone),
        isActive: b.isActive,
        entries: n(b.entries),
        input,
        output,
        cacheCreate,
        cacheRead,
        tokens: n(b.totalTokens) || input + output + cacheCreate + cacheRead,
        cost: n(b.costUSD),
        models: b.models ?? [],
        burnRate: b.burnRate
          ? { costPerHour: n(b.burnRate.costPerHour), tokensPerMinute: n(b.burnRate.tokensPerMinute) }
          : null,
        projection: b.projection
          ? {
              remainingMinutes: n(b.projection.remainingMinutes),
              totalCost: n(b.projection.totalCost),
              totalTokens: n(b.projection.totalTokens),
            }
          : null,
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function normalizeSessionDetail(report: ClaudeSessionDetailReport): SessionRequest[] {
  return (report.entries ?? [])
    .map((e) => ({
      timestamp: e.timestamp,
      model: e.model || UNKNOWN_MODEL,
      input: n(e.inputTokens),
      output: n(e.outputTokens),
      cacheCreate: n(e.cacheCreationTokens),
      cacheRead: n(e.cacheReadTokens),
    }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

