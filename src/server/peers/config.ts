/**
 * PEERS lists other copies of this dashboard. Each entry works both ways: this
 * server pulls that dashboard's usage and merges it in, and that machine may
 * pull this one's (GET /api/peer/*). So two machines list each other.
 *
 *   PEERS=192.168.1.20:3077,office=192.168.1.21:3077,https://ccusage.example.lan
 *   PEERS=["192.168.1.20:3077", "office=192.168.1.21:3077"]
 *
 * An entry is `[name=]address`; the address is host:port (http assumed) or a
 * URL. Without a port and scheme the port is 3077, this project's default.
 */

export const DEFAULT_PEER_PORT = "3077";

export interface Peer {
  /** Display name: the given one, else host:port. */
  name: string;
  /** Base URL without a trailing slash, e.g. http://192.168.1.20:3077. */
  url: string;
  /** Host name or IP, IPv6 without brackets; requests from it are let in. */
  host: string;
}

const NAMED = /^([^=:/[\]]+)=(.+)$/;

function entries(value: string): string[] {
  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string");
    } catch {
      // Not JSON after all: fall through to the comma list.
    }
  }
  return trimmed.split(/[,\n]/);
}

export function parsePeer(entry: string): Peer | string {
  let text = entry.trim();
  let name = "";
  const named = NAMED.exec(text);
  if (named) {
    name = named[1].trim();
    text = named[2].trim();
  }
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `http://${text}`);
  } catch {
    return `invalid address "${entry.trim()}"`;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return `"${entry.trim()}": only http and https are supported`;
  }
  if (!hasScheme && url.port === "") url.port = DEFAULT_PEER_PORT;
  const base = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  return {
    name: name || url.host,
    url: base,
    host: url.hostname.replace(/^\[|\]$/g, "").toLowerCase(),
  };
}

const warned = new Set<string>();

/** Valid peers from a PEERS value; bad entries are logged once and skipped. */
export function parsePeers(value: string | undefined): Peer[] {
  const peers: Peer[] = [];
  for (const entry of entries(value ?? "")) {
    if (!entry.trim()) continue;
    const peer = parsePeer(entry);
    if (typeof peer === "string") {
      if (!warned.has(peer)) {
        warned.add(peer);
        console.warn(`[peers] PEERS: ${peer}; ignored`);
      }
      continue;
    }
    if (!peers.some((p) => p.url === peer.url)) peers.push(peer);
  }
  return peers;
}
