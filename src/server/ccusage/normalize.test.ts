import { describe, expect, it } from "vitest";

import { normalize } from "./normalize";
import { buildProjectNames } from "./projectName";

describe("buildProjectNames", () => {
  it("strips the shared prefix and keeps dashes in names", () => {
    const names = buildProjectNames(
      ["-home-me-repo-audit", "-home-me-repo-multimedia-explorer", "-home-me-work-x"],
      new Map(),
    );
    expect(names.get("-home-me-repo-audit")).toBe("repo-audit");
    expect(names.get("-home-me-repo-multimedia-explorer")).toBe("repo-multimedia-explorer");
    expect(names.get("-home-me-work-x")).toBe("work-x");
  });

  it("keeps the last segment when one project is the prefix itself", () => {
    const names = buildProjectNames(["-home-me", "-home-me-repo"], new Map());
    expect(names.get("-home-me")).toBe("me");
    expect(names.get("-home-me-repo")).toBe("repo");
  });

  it("falls back to stripping the home folder for a single project, and honors aliases", () => {
    expect(buildProjectNames(["-home-me-repo-a"], new Map()).get("-home-me-repo-a")).toBe("repo-a");
    const aliased = buildProjectNames(["-home-me-repo-a"], new Map([["-home-me-repo-a", "A"]]));
    expect(aliased.get("-home-me-repo-a")).toBe("A");
  });
});

describe("normalize", () => {
  const row = (date: string, cost: number) => ({
    date,
    inputTokens: 1,
    outputTokens: 2,
    totalCost: cost,
    modelBreakdowns: [{ modelName: "opus", inputTokens: 1, outputTokens: 2, cost }],
  });

  it("splits Claude by project and drops Claude from the unified report", () => {
    const n = normalize(
      { projects: { "-home-me-repo-a": [row("2026-12-01", 1)], "-home-me-repo-b": [row("2026-12-02", 2)] } },
      {
        daily: [
          {
            period: "2026-12-01",
            agents: [
              { agent: "claude", totalCost: 1, modelBreakdowns: [{ modelName: "opus", cost: 1 }] },
              { agent: "codex", totalCost: 4, modelBreakdowns: [{ modelName: "gpt", inputTokens: 5, cost: 4 }] },
            ],
          },
        ],
      },
      new Map(),
    );
    expect(n.facts.reduce((s, f) => s + f.cost, 0)).toBe(7);
    expect(n.agents).toEqual(["claude", "codex"]);
    expect(n.projects.map((p) => p.id)).toEqual([
      "claude:-home-me-repo-a",
      "claude:-home-me-repo-b",
      "codex:__unattributed__",
    ]);
    expect(n.projects[2].unattributed).toBe(true);
  });

  it("accepts the empty Claude report shape", () => {
    const n = normalize({ daily: [] }, { daily: [] }, new Map());
    expect(n.facts).toEqual([]);
  });

  it("keeps rows without a model breakdown and drops empty ones", () => {
    const n = normalize(
      { projects: { "-p": [{ date: "2026-12-01", inputTokens: 3, totalCost: 0.5, modelsUsed: ["x"] }, { date: "2026-12-02" }] } },
      { daily: [] },
      new Map(),
    );
    expect(n.facts).toHaveLength(1);
    expect(n.facts[0]).toMatchObject({ model: "x", input: 3, cost: 0.5 });
  });
});

describe("normalizeSessions", () => {
  it("maps projects, dates in the timezone, and sorts newest first", async () => {
    const { normalizeSessions } = await import("./normalize");
    const sessions = normalizeSessions(
      {
        sessions: [
          {
            sessionId: "a",
            projectPath: "-home-me-repo-a",
            firstActivity: "2026-12-01T15:30:00Z",
            lastActivity: "2026-12-02T01:00:00Z",
            inputTokens: 1,
            outputTokens: 2,
            totalCost: 3,
            modelsUsed: ["opus"],
          },
          {
            sessionId: "b",
            projectPath: "-home-me-repo-b",
            lastActivity: "2026-12-05T00:00:00Z",
            totalTokens: 9,
          },
        ],
      },
      "Asia/Taipei",
    );
    expect(sessions.map((s) => s.id)).toEqual(["b", "a"]);
    const a = sessions[1];
    expect(a.projectId).toBe("claude:-home-me-repo-a");
    // 15:30Z is 23:30 in Taipei; 01:00Z next day is 09:00.
    expect([a.firstDate, a.lastDate]).toEqual(["2026-12-01", "2026-12-02"]);
    expect(a.tokens).toBe(3);
    // Missing firstActivity falls back to lastActivity.
    expect(sessions[0].firstActivity).toBe("2026-12-05T00:00:00Z");
    expect(sessions[0].tokens).toBe(9);
  });
});

describe("normalizeBlocks", () => {
  it("drops gaps, sums tokens, keeps burn rate and projection of the active block", async () => {
    const { normalizeBlocks } = await import("./normalize");
    const blocks = normalizeBlocks(
      {
        blocks: [
          {
            id: "b2", startTime: "2026-12-19T12:00:00Z", endTime: "2026-12-19T17:00:00Z", actualEndTime: "2026-12-19T14:00:00Z",
            isActive: true, isGap: false, entries: 3, costUSD: 2,
            tokenCounts: { inputTokens: 1, outputTokens: 2, cacheCreationInputTokens: 3, cacheReadInputTokens: 4 },
            models: ["opus"], burnRate: { costPerHour: 1, tokensPerMinute: 2 }, projection: { remainingMinutes: 180, totalCost: 5, totalTokens: 50 },
          },
          {
            id: "gap", startTime: "2026-12-19T07:00:00Z", endTime: "2026-12-19T12:00:00Z", actualEndTime: null,
            isActive: false, isGap: true, entries: 0, burnRate: null, projection: null,
          },
          {
            id: "b1", startTime: "2026-12-18T16:30:00Z", endTime: "2026-12-18T21:30:00Z", actualEndTime: "2026-12-18T18:00:00Z",
            isActive: false, isGap: false, entries: 1, costUSD: 1, totalTokens: 9, burnRate: null, projection: null,
          },
        ],
      },
      "Asia/Taipei",
    );
    expect(blocks.map((b) => b.id)).toEqual(["b1", "b2"]);
    // 16:30Z is 00:30 the next day in Taipei.
    expect(blocks[0].startDate).toBe("2026-12-19");
    expect(blocks[1].tokens).toBe(10);
    expect(blocks[1].projection?.totalCost).toBe(5);
    expect(blocks[0].burnRate).toBeNull();
  });
});
