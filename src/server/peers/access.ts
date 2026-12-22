import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import type { Peer } from "@/server/peers/config";

/**
 * Who may call /api/peer/*: this machine itself and the hosts listed in
 * PEERS. The address comes from X-Forwarded-For, which Next.js fills with the
 * socket address only when the client sent none, so a client can claim another
 * address. That is no worse than the rest of the dashboard, which has no login
 * at all; this check keeps the peer API to machines you listed, it does not
 * authenticate them.
 */

const DNS_TTL_MS = 60_000;
const resolved = new Map<string, { at: number; ips: Promise<string[]> }>();

export function normalizeIp(ip: string): string {
  let v = ip.trim().toLowerCase();
  if (v.startsWith("[")) v = v.slice(1, v.indexOf("]") > 0 ? v.indexOf("]") : undefined);
  const zone = v.indexOf("%");
  if (zone >= 0) v = v.slice(0, zone);
  // IPv4 clients of a dual-stack socket show up as ::ffff:a.b.c.d.
  if (v.startsWith("::ffff:") && isIP(v.slice(7)) === 4) v = v.slice(7);
  return v;
}

function isLoopback(ip: string): boolean {
  return ip === "::1" || (isIP(ip) === 4 && ip.startsWith("127."));
}

/** The address the request came from, as Next.js recorded it. */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (!forwarded) return null;
  // A proxy in front appends the address it saw; the last one is the nearest.
  const last = forwarded.split(",").at(-1)?.trim();
  return last ? normalizeIp(last) : null;
}

function addressesOf(host: string): Promise<string[]> {
  if (isIP(host)) return Promise.resolve([normalizeIp(host)]);
  const now = Date.now();
  const hit = resolved.get(host);
  if (hit && now - hit.at < DNS_TTL_MS) return hit.ips;
  const ips = lookup(host, { all: true })
    .then((list) => list.map((a) => normalizeIp(a.address)))
    .catch(() => [] as string[]);
  resolved.set(host, { at: now, ips });
  return ips;
}

export async function isAllowedPeer(headers: Headers, peers: Peer[]): Promise<boolean> {
  const ip = clientIp(headers);
  if (!ip) return false;
  if (isLoopback(ip)) return true;
  for (const peer of peers) {
    if ((await addressesOf(peer.host)).includes(ip)) return true;
  }
  return false;
}
