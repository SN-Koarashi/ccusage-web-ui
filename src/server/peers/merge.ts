import { mergeFacts } from "@/server/ccusage/normalize";
import type { BlockInfo, Fact, ProjectInfo, SessionInfo } from "@/lib/usage/types";

/** One machine's data: this one (`source` null) or a peer. */
export interface Source {
  /** Peer name shown in the UI; null for this machine. */
  source: string | null;
  /** Unique per source (the peer's URL); keeps block ids apart. */
  key: string;
  facts: Fact[];
  projects: ProjectInfo[];
  sessions: SessionInfo[];
  blocks: BlockInfo[];
}

export interface Merged {
  facts: Fact[];
  projects: ProjectInfo[];
  sessions: SessionInfo[];
  blocks: BlockInfo[];
  /** Session id → key of the source that has it. */
  sessionSource: Map<string, string>;
}

/**
 * Merge several machines into one dashboard. A project is a folder key, so the
 * same path on two machines is one project; usage of one day × agent ×
 * project × model is summed. Sessions and billing blocks stay per machine
 * (blocks are computed from each machine's own requests), tagged with their
 * source. The first source wins where two disagree: pass this machine first.
 */
export function mergeSources(sources: Source[], aliases: Map<string, string>): Merged {
  const facts = mergeFacts(sources.flatMap((s) => s.facts));

  const info = new Map<string, ProjectInfo>();
  for (const s of sources) {
    for (const p of s.projects) {
      const known = info.get(p.id);
      if (!known) info.set(p.id, p);
      else if (!known.path && p.path) info.set(p.id, { ...known, path: p.path });
    }
  }

  const agentCost = new Map<string, Map<string, number>>();
  for (const f of facts) {
    const costs = agentCost.get(f.projectId) ?? new Map<string, number>();
    costs.set(f.agent, (costs.get(f.agent) ?? 0) + f.cost);
    agentCost.set(f.projectId, costs);
  }

  const projects: ProjectInfo[] = [];
  for (const [id, costs] of agentCost) {
    const p = info.get(id);
    if (!p) continue;
    const agents = [...costs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([a]) => a);
    // This machine's aliases also name folders that only a peer has.
    const alias = p.unattributed ? undefined : aliases.get(p.raw);
    projects.push({ ...p, agents, name: alias ?? p.name });
  }
  projects.sort(
    (a, b) =>
      Number(a.unattributed) - Number(b.unattributed) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );

  const sessionSource = new Map<string, string>();
  const sessions: SessionInfo[] = [];
  for (const s of sources) {
    for (const session of s.sessions) {
      if (sessionSource.has(session.id)) continue;
      sessionSource.set(session.id, s.key);
      sessions.push(s.source ? { ...session, source: s.source } : session);
    }
  }
  sessions.sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));

  const blocks = sources
    .flatMap((s) =>
      s.source ? s.blocks.map((b) => ({ ...b, id: `${s.key}#${b.id}`, source: s.source! })) : s.blocks,
    )
    .sort((a, b) => a.start.localeCompare(b.start));

  return { facts, projects, sessions, blocks, sessionSource };
}
