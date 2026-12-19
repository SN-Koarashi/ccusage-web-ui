import { buildProjectNames } from "@/server/ccusage/projectName";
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

export function projectId(agent: string, raw: string): string {
  return `${agent}:${raw}`;
}

export interface Normalized {
  facts: Fact[];
  projects: ProjectInfo[];
  agents: string[];
  models: string[];
}

export function normalize(
  claude: ClaudeInstancesReport,
  unified: UnifiedDailyReport,
  aliases: Map<string, string>,
): Normalized {
  const facts: Fact[] = [];
  const projects = new Map<string, ProjectInfo>();

  // Claude: per project, from the --instances report.
  const claudeProjects = claude.projects ?? {};
  const names = buildProjectNames(Object.keys(claudeProjects), aliases);
  for (const [raw, rows] of Object.entries(claudeProjects)) {
    const id = projectId("claude", raw);
    projects.set(id, {
      id,
      agent: "claude",
      raw,
      name: names.get(raw) ?? raw,
      unattributed: false,
    });
    for (const row of rows) {
      facts.push(...rowFacts(row, { date: row.date, agent: "claude", projectId: id }));
    }
  }

  // Every other agent: ccusage cannot attribute usage to a project yet.
  // The unified report also contains Claude; skip it, or Claude counts twice.
  for (const day of unified.daily ?? []) {
    for (const row of day.agents ?? []) {
      if (row.agent === "claude") continue;
      const id = projectId(row.agent, UNATTRIBUTED);
      if (!projects.has(id)) {
        projects.set(id, {
          id,
          agent: row.agent,
          raw: UNATTRIBUTED,
          name: "",
          unattributed: true,
        });
      }
      facts.push(...rowFacts(row, { date: day.period, agent: row.agent, projectId: id }));
    }
  }

  facts.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.projectId.localeCompare(b.projectId) ||
      a.model.localeCompare(b.model),
  );

  // Only list projects that still have facts after empty rows were dropped.
  const used = new Set(facts.map((f) => f.projectId));
  const projectList = [...projects.values()]
    .filter((p) => used.has(p.id))
    .sort((a, b) => a.agent.localeCompare(b.agent) || a.name.localeCompare(b.name));

  return {
    facts,
    projects: projectList,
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
        projectId: projectId("claude", s.projectPath),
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

