import { getServerConfig, type ServerConfig } from "@/server/config";
import {
  normalize,
  normalizeBlocks,
  normalizeSessionDetail,
  normalizeSessions,
  type ClaudeBlocksReport,
  type ClaudeInstancesReport,
  type ClaudeSessionDetailReport,
  type ClaudeSessionsReport,
  type CodexAttribution,
  type CodexSessionsReport,
  type Normalized,
  type UnifiedDailyReport,
} from "@/server/ccusage/normalize";
import { codexSessionCwds } from "@/server/ccusage/codexRollouts";
import { ccusageVersion, runJson } from "@/server/ccusage/runner";
import type {
  BlockInfo,
  BlocksPayload,
  SessionDetailPayload,
  SessionInfo,
  SessionsPayload,
  UsagePayload,
} from "@/lib/usage/types";

interface Snapshot extends Normalized {
  sessions: SessionInfo[];
  blocks: BlockInfo[];
  fetchedAt: number;
  /** Settings the snapshot was built with; a change invalidates it. */
  key: string;
  config: UsagePayload["config"];
}

interface CacheState {
  snapshot: Snapshot | null;
  inflight: Promise<Snapshot> | null;
}

// Kept on globalThis so dev-server hot reloads don't drop the cache.
const g = globalThis as typeof globalThis & { __ccusageCache?: CacheState };
const cache: CacheState = (g.__ccusageCache ??= { snapshot: null, inflight: null });

function cacheKey(config: ServerConfig): string {
  return JSON.stringify([
    config.ccusageBin,
    config.offline,
    config.mode,
    config.timezone,
    [...config.projectAliases],
  ]);
}

async function load(config: ServerConfig): Promise<Snapshot> {
  const [claude, unified, sessions, blocks, version] = await Promise.all([
    runJson<ClaudeInstancesReport>(config, [
      "claude",
      "daily",
      "--instances",
      "--breakdown",
      "--mode",
      config.mode,
    ]),
    runJson<UnifiedDailyReport>(config, ["daily", "--by-agent"]),
    runJson<ClaudeSessionsReport>(config, ["claude", "session", "--breakdown", "--mode", config.mode]),
    runJson<ClaudeBlocksReport>(config, ["claude", "blocks", "--mode", config.mode]),
    ccusageVersion(config),
  ]);

  const codex = await loadCodexAttribution(config, unified);

  return {
    ...normalize(claude, unified, config.projectAliases, codex),
    sessions: normalizeSessions(sessions, config.timezone),
    blocks: normalizeBlocks(blocks, config.timezone),
    fetchedAt: Date.now(),
    key: cacheKey(config),
    config: {
      timezone: config.timezone,
      offline: config.offline,
      mode: config.mode,
      ccusageVersion: version,
    },
  };
}

const CODEX_CONCURRENCY = 4;

/**
 * Codex usage per folder: ccusage filters `codex session` by entry date, so one
 * run per day with Codex usage gives each session's share of that day; the
 * session's rollout file names its folder. Best effort: on failure Codex usage
 * stays unattributed instead of failing the whole snapshot.
 */
async function loadCodexAttribution(
  config: ServerConfig,
  unified: UnifiedDailyReport,
): Promise<CodexAttribution | undefined> {
  const dates = (unified.daily ?? [])
    .filter((d) => d.agents?.some((a) => a.agent === "codex"))
    .map((d) => d.period);
  if (dates.length === 0) return undefined;

  try {
    const cwds = codexSessionCwds();
    const days = new Map<string, CodexSessionsReport>();
    let next = 0;
    const worker = async () => {
      while (next < dates.length) {
        const date = dates[next++];
        days.set(
          date,
          await runJson<CodexSessionsReport>(config, ["codex", "session", "--since", date, "--until", date]),
        );
      }
    };
    await Promise.all(Array.from({ length: Math.min(CODEX_CONCURRENCY, dates.length) }, worker));
    return { days, cwds: await cwds };
  } catch (error) {
    console.error("[ccusage] Codex project attribution failed; Codex usage stays unattributed:", error);
    return undefined;
  }
}

function refresh(config: ServerConfig): Promise<Snapshot> {
  // Collapse concurrent refreshes into one ccusage run.
  cache.inflight ??= load(config)
    .then((snapshot) => {
      cache.snapshot = snapshot;
      return snapshot;
    })
    .finally(() => {
      cache.inflight = null;
    });
  return cache.inflight;
}

/**
 * Stale-while-revalidate: a fresh snapshot is returned as is; an expired one
 * is returned at once (marked stale) while ccusage runs in the background.
 * Only the first request, a settings change, or `force` waits for ccusage.
 */
export async function getSnapshot(
  { force = false }: { force?: boolean } = {},
): Promise<{ snapshot: Snapshot; stale: boolean }> {
  const config = getServerConfig();
  const current = cache.snapshot;
  const usable = current && current.key === cacheKey(config);

  if (!force && usable) {
    if (Date.now() - current.fetchedAt < config.cacheTtlMs) {
      return { snapshot: current, stale: false };
    }
    refresh(config).catch((error) => {
      console.error("[ccusage] background refresh failed:", error);
    });
    return { snapshot: current, stale: true };
  }

  return { snapshot: await refresh(config), stale: false };
}

export interface RangeFilter {
  since?: string;
  until?: string;
}

/** Build the API payload, keeping only facts inside [since, until]. */
export function toPayload(
  { snapshot, stale }: { snapshot: Snapshot; stale: boolean },
  { since, until }: RangeFilter,
): UsagePayload {
  const facts = snapshot.facts.filter(
    (f) => (!since || f.date >= since) && (!until || f.date <= until),
  );
  const projectIds = new Set(facts.map((f) => f.projectId));

  return {
    fetchedAt: new Date(snapshot.fetchedAt).toISOString(),
    stale,
    config: snapshot.config,
    range: {
      first: facts[0]?.date ?? null,
      last: facts.at(-1)?.date ?? null,
    },
    agents: [...new Set(facts.map((f) => f.agent))].sort(),
    models: [...new Set(facts.map((f) => f.model))].sort(),
    projects: snapshot.projects.filter((p) => projectIds.has(p.id)),
    facts,
  };
}

/** Sessions that overlap [since, until] (a session can span several days). */
export function toSessionsPayload(
  { snapshot }: { snapshot: Snapshot },
  { since, until }: RangeFilter,
): SessionsPayload {
  return {
    fetchedAt: new Date(snapshot.fetchedAt).toISOString(),
    sessions: snapshot.sessions.filter(
      (s) => (!since || s.lastDate >= since) && (!until || s.firstDate <= until),
    ),
  };
}

export function toBlocksPayload({ snapshot }: { snapshot: Snapshot }): BlocksPayload {
  return { fetchedAt: new Date(snapshot.fetchedAt).toISOString(), blocks: snapshot.blocks };
}

const detailCache = new Map<string, Promise<SessionDetailPayload>>();
const DETAIL_CACHE_MAX = 50;

/**
 * Every request of one session. Only ids from the current snapshot are
 * accepted, so nothing user-typed reaches ccusage's arguments. Cached per
 * snapshot: a refresh drops it.
 */
export async function getSessionDetail(id: string): Promise<SessionDetailPayload | null> {
  const { snapshot } = await getSnapshot();
  if (!snapshot.sessions.some((s) => s.id === id)) return null;

  const key = `${snapshot.fetchedAt}:${id}`;
  let pending = detailCache.get(key);
  if (!pending) {
    const config = getServerConfig();
    pending = runJson<ClaudeSessionDetailReport>(config, ["claude", "session", "--id", id, "--mode", config.mode]).then(
      (report) => ({ id, requests: normalizeSessionDetail(report) }),
    );
    pending.catch(() => detailCache.delete(key));
    if (detailCache.size >= DETAIL_CACHE_MAX) detailCache.delete(detailCache.keys().next().value!);
    detailCache.set(key, pending);
  }
  return pending;
}

