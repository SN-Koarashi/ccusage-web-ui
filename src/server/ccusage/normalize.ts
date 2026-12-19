import { buildProjectNames } from "@/server/ccusage/projectName";
import { UNATTRIBUTED, type Fact, type ProjectInfo } from "@/lib/usage/types";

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
