import type { CostMode, UserSettings } from "@/lib/usage/types";
import { parsePeers, type Peer } from "@/server/peers/config";
import { readSettings } from "@/server/settingsStore";

const COST_MODES: readonly CostMode[] = ["auto", "calculate", "display"];

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value == null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

function int(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** `raw=Name,raw2=Name 2` → Map. */
function aliases(value: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of (value ?? "").split(",")) {
    const i = pair.indexOf("=");
    if (i <= 0) continue;
    const key = pair.slice(0, i).trim();
    const name = pair.slice(i + 1).trim();
    if (key && name) map.set(key, name);
  }
  return map;
}

function systemTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export interface ServerConfig {
  /** Explicit path to a ccusage executable; empty means use the bundled one. */
  ccusageBin: string;
  /** Use ccusage's bundled pricing instead of fetching it online. */
  offline: boolean;
  mode: CostMode;
  /** IANA timezone used to group usage into days. */
  timezone: string;
  /** How long a ccusage snapshot is served before it is refreshed. */
  cacheTtlMs: number;
  /** Max time one ccusage run may take. */
  runTimeoutMs: number;
  /** Raw project key → display name. */
  projectAliases: Map<string, string>;
  /** Other dashboards to merge in, and to let in on /api/peer/* (PEERS). */
  peers: Peer[];
}

/** Defaults from environment variables (or built-in fallbacks). */
export function getEnvConfig(): ServerConfig {
  const env = process.env;
  const mode = (env.CCUSAGE_MODE ?? "auto") as CostMode;
  return {
    ccusageBin: env.CCUSAGE_BIN ?? "",
    offline: bool(env.CCUSAGE_OFFLINE, false),
    mode: COST_MODES.includes(mode) ? mode : "auto",
    timezone: env.CCUSAGE_TIMEZONE || env.TZ || systemTimezone(),
    cacheTtlMs: int(env.CACHE_TTL_SECONDS, 60) * 1000,
    runTimeoutMs: int(env.CCUSAGE_TIMEOUT_SECONDS, 120) * 1000,
    projectAliases: aliases(env.PROJECT_ALIASES),
    peers: parsePeers(env.PEERS),
  };
}

/** Apply saved settings on top of a base config. */
export function applySettings(base: ServerConfig, saved: UserSettings): ServerConfig {
  return {
    ...base,
    timezone: saved.timezone ?? base.timezone,
    mode: saved.mode ?? base.mode,
    offline: saved.offline ?? base.offline,
    cacheTtlMs: saved.cacheTtlSeconds != null ? saved.cacheTtlSeconds * 1000 : base.cacheTtlMs,
    projectAliases: new Map([...base.projectAliases, ...Object.entries(saved.projectAliases ?? {})]),
  };
}

/**
 * Environment defaults with the settings saved from the UI applied. Read on
 * every call (the settings file is re-read only when it changes), so changes
 * take effect without a restart.
 */
export function getServerConfig(): ServerConfig {
  return applySettings(getEnvConfig(), readSettings());
}
