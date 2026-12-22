/**
 * Shared by the server (which builds it) and the browser (which aggregates it).
 * Keep this file free of Node-only imports.
 */

/** Marks usage that cannot be attributed to a project (agents other than Claude Code and Codex). */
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

/**
 * A project is a folder: usage of every agent that ran there is merged into it.
 * Usage no folder can be found for goes to one unattributed project per agent.
 */
export interface ProjectInfo {
  id: string;
  /** Agents with usage in this project, highest cost first. */
  agents: string[];
  /** Folder key, e.g. `-home-alice-repo-foo` (Claude Code's encoding), or {@link UNATTRIBUTED}. */
  raw: string;
  /** Real folder path when an agent recorded one (Codex); Claude Code only gives `raw`. */
  path: string | null;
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
  /** Remote dashboards merged into this payload (PEERS); empty when none are set. */
  peers: PeerStatus[];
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
  /** Per model, largest cost first. */
  modelBreakdown: { model: string; cost: number; tokens: number }[];
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  tokens: number;
  cost: number;
  /** Name of the peer the session comes from; absent for this machine. */
  source?: string;
}

/** One API request inside a session. ccusage reports no per-request cost. */
export interface SessionRequest {
  timestamp: string;
  model: string;
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
}

export interface SessionDetailPayload {
  id: string;
  requests: SessionRequest[];
}

/** A Claude 5-hour billing block (ccusage `claude blocks`); gaps are dropped. */
export interface BlockInfo {
  id: string;
  /** ISO 8601. `end` is the scheduled end; `actualEnd` the last activity. */
  start: string;
  end: string;
  actualEnd: string | null;
  /** Start as YYYY-MM-DD in the configured timezone, for range filtering. */
  startDate: string;
  isActive: boolean;
  entries: number;
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  tokens: number;
  cost: number;
  models: string[];
  /** Only for the active block. */
  burnRate: { costPerHour: number; tokensPerMinute: number } | null;
  projection: { remainingMinutes: number; totalCost: number; totalTokens: number } | null;
  /** Name of the peer the block comes from; absent for this machine. */
  source?: string;
}

export interface BlocksPayload {
  fetchedAt: string;
  /** True while this server or a peer is still loading or refreshing. */
  stale: boolean;
  blocks: BlockInfo[];
}

export interface SessionsPayload {
  fetchedAt: string;
  stale: boolean;
  sessions: SessionInfo[];
}

/* ---------- Peers (remote dashboards) ---------- */

/** State of one remote dashboard listed in PEERS. */
export interface PeerStatus {
  name: string;
  url: string;
  /** Data from this peer is in the payload (possibly old, see `error`). */
  ok: boolean;
  /** When the peer last ran ccusage (ISO 8601), if its data was ever received. */
  fetchedAt: string | null;
  /** True while the first fetch is still running. */
  loading: boolean;
  /** Message of the last failed fetch; null when the last one succeeded. */
  error: string | null;
}

/** GET /api/peer/snapshot: this machine's own data, everything the dashboard shows. */
export interface PeerSnapshotPayload {
  /** Bumped when the shape changes incompatibly. */
  version: 1;
  /** Random per server process; lets a server notice it was given its own address. */
  instanceId: string;
  fetchedAt: string;
  stale: boolean;
  config: UsagePayload["config"];
  projects: ProjectInfo[];
  facts: Fact[];
  sessions: SessionInfo[];
  blocks: BlockInfo[];
}

/* ---------- Settings ---------- */

/** Settings the user can change in the UI. Every field is optional: unset means "use the default". */
export interface UserSettings {
  timezone?: string;
  mode?: CostMode;
  offline?: boolean;
  cacheTtlSeconds?: number;
  /** Raw Claude project folder → display name. */
  projectAliases?: Record<string, string>;
}

export interface EffectiveSettings {
  timezone: string;
  mode: CostMode;
  offline: boolean;
  cacheTtlSeconds: number;
  projectAliases: Record<string, string>;
}

export interface SettingsPayload {
  /** What is in force: defaults with the saved overrides applied. */
  effective: EffectiveSettings;
  /** From environment variables (or built-in defaults). */
  defaults: EffectiveSettings;
  /** Saved from the settings page. */
  overrides: UserSettings;
  storage: { path: string; writable: boolean };
}

export type SettingsErrors = Partial<Record<keyof UserSettings, string>>;
