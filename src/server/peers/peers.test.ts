import { describe, expect, it } from "vitest";

import { clientIp, isAllowedPeer, normalizeIp } from "@/server/peers/access";
import { parsePeer, parsePeers } from "@/server/peers/config";
import { mergeSources, type Source } from "@/server/peers/merge";
import type { BlockInfo, Fact, ProjectInfo, SessionInfo } from "@/lib/usage/types";

describe("parsePeers", () => {
  it("reads host:port lists, names, URLs and JSON arrays", () => {
    expect(parsePeers("192.168.1.20:3077, office=192.168.1.21:4000 ,https://lan.example/ccusage/")).toEqual([
      { name: "192.168.1.20:3077", url: "http://192.168.1.20:3077", host: "192.168.1.20" },
      { name: "office", url: "http://192.168.1.21:4000", host: "192.168.1.21" },
      { name: "lan.example", url: "https://lan.example/ccusage", host: "lan.example" },
    ]);
    expect(parsePeers('["a=10.0.0.1:3077", "10.0.0.2"]').map((p) => p.url)).toEqual([
      "http://10.0.0.1:3077",
      "http://10.0.0.2:3077",
    ]);
  });

  it("defaults the port only when no scheme is given, and handles IPv6", () => {
    expect(parsePeer("pc.local")).toMatchObject({ url: "http://pc.local:3077" });
    expect(parsePeer("http://pc.local")).toMatchObject({ url: "http://pc.local" });
    expect(parsePeer("[fe80::1]:3077")).toMatchObject({ url: "http://[fe80::1]:3077", host: "fe80::1" });
  });

  it("skips bad and duplicate entries", () => {
    expect(parsePeers("ftp://x, ,10.0.0.1:3077,10.0.0.1:3077")).toHaveLength(1);
    expect(parsePeers(undefined)).toEqual([]);
  });
});

describe("peer access", () => {
  const peers = parsePeers("192.168.1.20:3077");
  const headers = (xff: string) => new Headers({ "x-forwarded-for": xff });

  it("normalizes addresses", () => {
    expect(normalizeIp("::ffff:192.168.1.20")).toBe("192.168.1.20");
    expect(normalizeIp("[FE80::1%eth0]")).toBe("fe80::1");
    expect(clientIp(headers("10.0.0.9, 192.168.1.20"))).toBe("192.168.1.20");
  });

  it("lets in loopback and listed hosts only", async () => {
    expect(await isAllowedPeer(headers("::ffff:192.168.1.20"), peers)).toBe(true);
    expect(await isAllowedPeer(headers("127.0.0.1"), peers)).toBe(true);
    expect(await isAllowedPeer(headers("::1"), peers)).toBe(true);
    expect(await isAllowedPeer(headers("192.168.1.21"), peers)).toBe(false);
    expect(await isAllowedPeer(new Headers(), peers)).toBe(false);
  });
});

const fact = (over: Partial<Fact>): Fact => ({
  date: "2026-12-01",
  agent: "claude",
  projectId: "-home-a-app",
  model: "opus",
  input: 1,
  output: 1,
  cacheCreate: 0,
  cacheRead: 0,
  reasoning: 0,
  cost: 1,
  ...over,
});

const project = (id: string, over: Partial<ProjectInfo> = {}): ProjectInfo => ({
  id,
  agents: ["claude"],
  raw: id,
  path: null,
  name: id.split("-").at(-1)!,
  unattributed: false,
  ...over,
});

const session = (id: string, lastActivity: string) =>
  ({ id, lastActivity, firstActivity: lastActivity }) as SessionInfo;
const block = (id: string, start: string) => ({ id, start }) as BlockInfo;

describe("mergeSources", () => {
  const local: Source = {
    source: null,
    key: "",
    facts: [fact({}), fact({ date: "2026-12-03", projectId: "-home-a-web" })],
    projects: [project("-home-a-app"), project("-home-a-web")],
    sessions: [session("s1", "2026-12-01T10:00:00Z")],
    blocks: [block("2026-12-01T10:00:00.000Z", "2026-12-01T10:00:00.000Z")],
  };
  const remote: Source = {
    source: "office",
    key: "http://10.0.0.2:3077",
    facts: [fact({ cost: 2 }), fact({ date: "2026-12-02", projectId: "-home-b-api", agent: "codex", cost: 5 })],
    projects: [project("-home-a-app", { path: "/home/a/app" }), project("-home-b-api", { agents: ["codex"] })],
    sessions: [session("s2", "2026-12-02T10:00:00Z"), session("s1", "2026-12-01T10:00:00Z")],
    blocks: [block("2026-12-01T10:00:00.000Z", "2026-12-01T10:00:00.000Z")],
  };

  it("sums shared rows, keeps rows sorted by date, unions projects", () => {
    const m = mergeSources([local, remote], new Map([["-home-b-api", "API"]]));
    expect(m.facts.map((f) => [f.date, f.projectId, f.cost])).toEqual([
      ["2026-12-01", "-home-a-app", 3],
      ["2026-12-02", "-home-b-api", 5],
      ["2026-12-03", "-home-a-web", 1],
    ]);
    expect(m.projects.map((p) => [p.id, p.name, p.path, p.agents])).toEqual([
      ["-home-b-api", "API", null, ["codex"]],
      ["-home-a-app", "app", "/home/a/app", ["claude"]],
      ["-home-a-web", "web", null, ["claude"]],
    ]);
  });

  it("tags peer sessions and blocks, local first on duplicates", () => {
    const m = mergeSources([local, remote], new Map());
    expect(m.sessions.map((s) => [s.id, s.source])).toEqual([
      ["s2", "office"],
      ["s1", undefined],
    ]);
    expect(m.sessionSource.get("s2")).toBe("http://10.0.0.2:3077");
    expect(m.sessionSource.get("s1")).toBe("");
    expect(new Set(m.blocks.map((b) => b.id)).size).toBe(2);
    expect(m.blocks.find((b) => b.source)?.source).toBe("office");
  });
});
