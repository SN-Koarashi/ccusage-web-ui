/**
 * Shared by the server (which builds it) and the browser (which aggregates it).
 * Keep this file free of Node-only imports.
 */

/** Marks usage that ccusage cannot attribute to a project (non-Claude agents). */
export const UNATTRIBUTED = "__unattributed__";

/** One row of the fact table: one day × agent × project × model. */
export interface Fact {
  /** YYYY-MM-DD, grouped in the configured timezone. */
  date: string;
  agent: string;
  /** Key into {@link UsagePayload.projects}. */
  projectId: string;
  model: string;
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  /** Only some agents report reasoning tokens separately; 0 otherwise. */
  reasoning: number;
  /** USD. */
  cost: number;
}

export interface ProjectInfo {
  id: string;
  agent: string;
  /** Raw key from ccusage, e.g. `-home-alice-repo-foo`, or {@link UNATTRIBUTED}. */
  raw: string;
  /** Display name. Empty for unattributed projects: the UI translates those. */
  name: string;
  unattributed: boolean;
}

export type CostMode = "auto" | "calculate" | "display";

export interface UsagePayload {
  /** When ccusage was last run (ISO 8601). */
  fetchedAt: string;
  /** True when the cached snapshot is past its TTL and a refresh is running. */
  stale: boolean;
  config: {
    timezone: string;
    offline: boolean;
    mode: CostMode;
    ccusageVersion: string;
  };
  /** First and last date present in `facts` (after filtering). */
  range: { first: string | null; last: string | null };
  agents: string[];
  models: string[];
  projects: ProjectInfo[];
  facts: Fact[];
}

export interface UsageErrorPayload {
  error: string;
}

/** One Claude Code session (ccusage `claude session`). */
export interface SessionInfo {
  id: string;
  agent: string;
  /** Key into {@link UsagePayload.projects}. */
  projectId: string;
  /** ISO 8601 timestamps. */
  firstActivity: string;
  lastActivity: string;
  /** Same, as YYYY-MM-DD in the configured timezone, for range filtering. */
  firstDate: string;
  lastDate: string;
  models: string[];
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  tokens: number;
  cost: number;
}

export interface SessionsPayload {
  fetchedAt: string;
  sessions: SessionInfo[];
}
