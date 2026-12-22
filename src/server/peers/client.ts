import { randomUUID } from "node:crypto";

import type { ServerConfig } from "@/server/config";
import type { Peer } from "@/server/peers/config";
import type { PeerSnapshotPayload, PeerStatus, SessionDetailPayload } from "@/lib/usage/types";

/**
 * Pulls other dashboards' /api/peer/snapshot. Same caching as the local
 * snapshot: data is served for the cache TTL, then refreshed in the
 * background while the old copy is still served. A peer that fails keeps its
 * last good data (its status says it is failing) and is retried after the
 * TTL, at least RETRY_MIN_MS apart. Nothing ever waits for a peer except an
 * explicit refresh: until a peer's first answer arrives, the payload is
 * marked stale so the browser checks back in a few seconds.
 */

const RETRY_MIN_MS = 15_000;
/** A peer whose own snapshot was stale is refreshing; ask again soon. */
const STALE_PEER_RECHECK_MS = 3_000;

interface Entry {
  data: PeerSnapshotPayload | null;
  /** When `data` was received. */
  receivedAt: number;
  error: string | null;
  errorAt: number;
  inflight: Promise<void> | null;
}

const g = globalThis as typeof globalThis & {
  __ccusagePeers?: Map<string, Entry>;
  __ccusageInstanceId?: string;
};
const entries: Map<string, Entry> = (g.__ccusagePeers ??= new Map());

/** Random per process: a peer answering with ours is this server itself. */
export const INSTANCE_ID: string = (g.__ccusageInstanceId ??= randomUUID());

export interface PeerResult {
  peer: Peer;
  data: PeerSnapshotPayload | null;
  status: PeerStatus;
  /** A fetch is running whose result is not in `data` yet. */
  pending: boolean;
}

function message(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "TimeoutError") return "timed out";
    const cause = (error as Error & { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message) return `${error.message}: ${cause.message}`;
    return error.message;
  }
  return String(error);
}

async function getPeerJson<T>(peer: Peer, path: string, timeoutMs: number): Promise<T> {
  const res = await fetch(`${peer.url}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${res.status}: not a ccusage-web-gui peer API (no JSON)`);
  }
  if (!res.ok) {
    const error = (body as { error?: unknown })?.error;
    throw new Error(`HTTP ${res.status}${typeof error === "string" ? `: ${error}` : ""}`);
  }
  return body as T;
}

function check(body: PeerSnapshotPayload): PeerSnapshotPayload {
  if (body?.version !== 1) throw new Error("unsupported peer API version; update both dashboards");
  if (body.instanceId === INSTANCE_ID) throw new Error("this address is this dashboard itself");
  for (const key of ["facts", "projects", "sessions", "blocks"] as const) {
    if (!Array.isArray(body[key])) throw new Error(`malformed peer snapshot (${key})`);
  }
  return body;
}

function entryOf(peer: Peer): Entry {
  let entry = entries.get(peer.url);
  if (!entry) {
    entry = { data: null, receivedAt: 0, error: null, errorAt: 0, inflight: null };
    entries.set(peer.url, entry);
  }
  return entry;
}

function refresh(peer: Peer, entry: Entry, config: ServerConfig, force: boolean): Promise<void> {
  entry.inflight ??= getPeerJson<PeerSnapshotPayload>(
    peer,
    `/api/peer/snapshot${force ? "?refresh=1" : ""}`,
    // The peer may have to run ccusage first, which has this much time.
    config.runTimeoutMs + 10_000,
  )
    .then((body) => {
      entry.data = check(body);
      entry.receivedAt = Date.now();
      entry.error = null;
    })
    .catch((error: unknown) => {
      entry.error = message(error);
      entry.errorAt = Date.now();
      console.error(`[peers] ${peer.name} (${peer.url}): ${entry.error}`);
    })
    .finally(() => {
      entry.inflight = null;
    });
  return entry.inflight;
}

function status(peer: Peer, entry: Entry): PeerStatus {
  return {
    name: peer.name,
    url: peer.url,
    ok: entry.data != null,
    fetchedAt: entry.data?.fetchedAt ?? null,
    loading: entry.data == null && entry.error == null && entry.inflight != null,
    error: entry.error,
  };
}

/**
 * Every configured peer's latest data. `force` (the refresh button) waits for
 * each peer to re-run ccusage; otherwise this never waits.
 */
export async function getPeers(config: ServerConfig, { force = false } = {}): Promise<PeerResult[]> {
  const now = Date.now();
  const retryMs = Math.max(config.cacheTtlMs, RETRY_MIN_MS);

  return Promise.all(
    config.peers.map(async (peer) => {
      const entry = entryOf(peer);
      if (force) {
        await refresh(peer, entry, config, true);
      } else {
        const freshFor = entry.data?.stale ? STALE_PEER_RECHECK_MS : config.cacheTtlMs;
        const expired = !entry.data || now - entry.receivedAt >= freshFor;
        const backingOff = entry.error != null && now - entry.errorAt < retryMs;
        if (expired && !backingOff) void refresh(peer, entry, config, false);
      }
      return {
        peer,
        data: entry.data,
        status: status(peer, entry),
        pending: entry.inflight != null || !!entry.data?.stale,
      };
    }),
  );
}

/** Every request of one session that lives on `peer`. */
export function getPeerSessionDetail(
  peer: Peer,
  id: string,
  config: ServerConfig,
): Promise<SessionDetailPayload> {
  return getPeerJson<SessionDetailPayload>(
    peer,
    `/api/peer/sessions/${encodeURIComponent(id)}`,
    config.runTimeoutMs + 10_000,
  );
}
