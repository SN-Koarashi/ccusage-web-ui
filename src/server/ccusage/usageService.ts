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
import { getPeerSessionDetail, getPeers, INSTANCE_ID, type PeerResult } from "@/server/peers/client";
import { mergeSources, type Source } from "@/server/peers/merge";
import type {
  BlockInfo,
  BlocksPayload,
  PeerSnapshotPayload,
  PeerStatus,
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

/**
 * What the dashboard shows: this machine's snapshot with every peer's merged
 * in. Same shape as a snapshot, plus where each session lives.
 */
interface View {
  facts: Snapshot["facts"];
  projects: Snapshot["projects"];
  sessions: SessionInfo[];
  blocks: BlockInfo[];
  fetchedAt: number;
  config: UsagePayload["config"];
  /** Session id → the peer that has it and that peer's snapshot time, for sessions not on this machine. */
  sessionPeer: Map<string, { url: string; fetchedAt: string }>;
}

interface ViewResult {
  view: View;
  /** This machine's snapshot or a peer's is being loaded or refreshed. */
  stale: boolean;
  peers: PeerStatus[];
}

let merged: { key: string; view: View } | null = null;

function buildView(snapshot: Snapshot, peers: PeerResult[], config: ServerConfig): View {
  const remote = peers.filter((p) => p.data);
  if (remote.length === 0) return { ...snapshot, sessionPeer: new Map() };

  // Merging is cheap but not free: redo it only when an input changed.
  const key = JSON.stringify([
    snapshot.fetchedAt,
    snapshot.key,
    remote.map((p) => [p.peer.url, p.peer.name, p.data!.instanceId, p.data!.fetchedAt]),
  ]);
  if (merged?.key === key) return merged.view;

  const sources: Source[] = [
    { ...snapshot, source: null, key: "" },
    ...remote.map((p) => ({ ...p.data!, source: p.peer.name, key: p.peer.url })),
  ];
  const m = mergeSources(sources, config.projectAliases);
  const peerFetchedAt = new Map(remote.map((p) => [p.peer.url, p.data!.fetchedAt]));
  const sessionPeer: View["sessionPeer"] = new Map();
  for (const [id, url] of m.sessionSource) {
    if (url) sessionPeer.set(id, { url, fetchedAt: peerFetchedAt.get(url)! });
  }
  const view: View = {
    facts: m.facts,
    projects: m.projects,
    sessions: m.sessions,
    blocks: m.blocks,
    fetchedAt: snapshot.fetchedAt,
    config: snapshot.config,
    sessionPeer,
  };
  merged = { key, view };
  return view;
}

/** This machine's snapshot merged with every peer in PEERS (see getSnapshot, getPeers). */
export async function getView({ force = false }: { force?: boolean } = {}): Promise<ViewResult> {
  const config = getServerConfig();
  const [local, peers] = await Promise.all([getSnapshot({ force }), getPeers(config, { force })]);
  return {
    view: buildView(local.snapshot, peers, config),
    stale: local.stale || peers.some((p) => p.pending),
    peers: peers.map((p) => p.status),
  };
}

export interface RangeFilter {
  since?: string;
  until?: string;
}

/** Build the API payload, keeping only facts inside [since, until]. */
export function toPayload({ view, stale, peers }: ViewResult, { since, until }: RangeFilter): UsagePayload {
  const facts = view.facts.filter(
    (f) => (!since || f.date >= since) && (!until || f.date <= until),
  );
  const projectIds = new Set(facts.map((f) => f.projectId));

  return {
    fetchedAt: new Date(view.fetchedAt).toISOString(),
    stale,
    config: view.config,
    range: {
      first: facts[0]?.date ?? null,
      last: facts.at(-1)?.date ?? null,
    },
    agents: [...new Set(facts.map((f) => f.agent))].sort(),
    models: [...new Set(facts.map((f) => f.model))].sort(),
    projects: view.projects.filter((p) => projectIds.has(p.id)),
    facts,
    peers,
  };
}

/** Sessions that overlap [since, until] (a session can span several days). */
export function toSessionsPayload({ view, stale }: ViewResult, { since, until }: RangeFilter): SessionsPayload {
  return {
    fetchedAt: new Date(view.fetchedAt).toISOString(),
    stale,
    sessions: view.sessions.filter(
      (s) => (!since || s.lastDate >= since) && (!until || s.firstDate <= until),
    ),
  };
}

export function toBlocksPayload({ view, stale }: ViewResult): BlocksPayload {
  return { fetchedAt: new Date(view.fetchedAt).toISOString(), stale, blocks: view.blocks };
}

/** GET /api/peer/snapshot: this machine's data only, never what it pulled from peers. */
export function toPeerSnapshot({ snapshot, stale }: { snapshot: Snapshot; stale: boolean }): PeerSnapshotPayload {
  return {
    version: 1,
    instanceId: INSTANCE_ID,
    fetchedAt: new Date(snapshot.fetchedAt).toISOString(),
    stale,
    config: snapshot.config,
    projects: snapshot.projects,
    facts: snapshot.facts,
    sessions: snapshot.sessions,
    blocks: snapshot.blocks,
  };
}

const detailCache = new Map<string, Promise<SessionDetailPayload>>();
const DETAIL_CACHE_MAX = 50;

function cachedDetail(key: string, load: () => Promise<SessionDetailPayload>): Promise<SessionDetailPayload> {
  let pending = detailCache.get(key);
  if (!pending) {
    pending = load();
    pending.catch(() => detailCache.delete(key));
    if (detailCache.size >= DETAIL_CACHE_MAX) detailCache.delete(detailCache.keys().next().value!);
    detailCache.set(key, pending);
  }
  return pending;
}

/**
 * Every request of one session on this machine. Only ids from the current
 * snapshot are accepted, so nothing user-typed reaches ccusage's arguments.
 * Cached per snapshot: a refresh drops it.
 */
export async function getLocalSessionDetail(id: string): Promise<SessionDetailPayload | null> {
  const { snapshot } = await getSnapshot();
  if (!snapshot.sessions.some((s) => s.id === id)) return null;

  return cachedDetail(`${snapshot.fetchedAt}:${id}`, () => {
    const config = getServerConfig();
    return runJson<ClaudeSessionDetailReport>(config, ["claude", "session", "--id", id, "--mode", config.mode]).then(
      (report) => ({ id, requests: normalizeSessionDetail(report) }),
    );
  });
}

/** Every request of one session, on this machine or asked of the peer that has it. */
export async function getSessionDetail(id: string): Promise<SessionDetailPayload | null> {
  const local = await getLocalSessionDetail(id);
  if (local) return local;

  const config = getServerConfig();
  const { view } = await getView();
  const at = view.sessionPeer.get(id);
  const peer = at && config.peers.find((p) => p.url === at.url);
  if (!peer) return null;
  return cachedDetail(`${peer.url}:${at.fetchedAt}:${id}`, () => getPeerSessionDetail(peer, id, config));
}
