import { describe, expect, it } from "vitest";

import { normalize } from "./normalize";
import { buildProjectNames, folderKey } from "./projectName";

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
      "-home-me-repo-a",
      "-home-me-repo-b",
      "codex:__unattributed__",
    ]);
    expect(n.projects[2]).toMatchObject({ unattributed: true, agents: ["codex"] });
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

describe("folderKey", () => {
  it("encodes a path as Claude Code names its project folders", () => {
    expect(folderKey("/home/me/repo/naculus_hono2")).toBe("-home-me-repo-naculus-hono2");
    expect(folderKey("/Users/me/my.app")).toBe("-Users-me-my-app");
  });
});

describe("normalize with Codex sessions", () => {
  const claude = {
    projects: {
      "-home-me-repo-a": [
        {
          date: "2026-12-01",
          inputTokens: 10,
          totalCost: 1,
          modelBreakdowns: [{ modelName: "opus", inputTokens: 10, cost: 1 }],
        },
      ],
    },
  };
  // Codex on 2026-12-01: 100 gpt tokens for $10.
  const unified = {
    daily: [
      {
        period: "2026-12-01",
        agents: [
          {
            agent: "codex",
            totalCost: 10,
            modelBreakdowns: [{ modelName: "gpt", inputTokens: 80, outputTokens: 20, cost: 10 }],
          },
        ],
      },
    ],
  };
  const session = (file: string, input: number, output: number, cost: number) => ({
    sessionId: `2026/12/01/${file}`,
    sessionFile: file,
    costUSD: cost,
    models: { gpt: { inputTokens: input, outputTokens: output } },
  });
  const cwds = new Map([
    ["rollout-1", "/home/me/repo/a"],
    ["rollout-2", "/home/me/repo/b_two"],
  ]);

  it("merges a folder's Claude and Codex usage into one project and keeps totals", () => {
    const n = normalize(claude, unified, new Map(), {
      cwds,
      days: new Map([
        ["2026-12-01", { sessions: [session("rollout-1", 40, 10, 5), session("rollout-2", 40, 10, 5)] }],
      ]),
    });
    expect(n.facts.reduce((s, f) => s + f.cost, 0)).toBe(11);
    const a = n.projects.find((p) => p.id === "-home-me-repo-a")!;
    expect(a.agents).toEqual(["codex", "claude"]);
    expect(a.path).toBe("/home/me/repo/a");
    const b = n.projects.find((p) => p.id === "-home-me-repo-b-two")!;
    expect(b).toMatchObject({ agents: ["codex"], path: "/home/me/repo/b_two", unattributed: false });
    expect(n.projects.some((p) => p.unattributed)).toBe(false);
    const codexB = n.facts.filter((f) => f.projectId === b.id);
    expect(codexB).toEqual([
      expect.objectContaining({ agent: "codex", model: "gpt", input: 40, output: 10, reasoning: 0, cost: 5 }),
    ]);
  });

  it("leaves usage of sessions without a known folder unattributed", () => {
    const n = normalize(claude, unified, new Map(), {
      cwds,
      days: new Map([
        ["2026-12-01", { sessions: [session("rollout-1", 40, 10, 5), session("rollout-gone", 40, 10, 5)] }],
      ]),
    });
    const rest = n.facts.filter((f) => f.projectId === "codex:__unattributed__");
    expect(rest).toEqual([expect.objectContaining({ input: 40, output: 10, cost: 5 })]);
    expect(n.facts.reduce((s, f) => s + f.cost, 0)).toBe(11);
  });

  it("keeps the whole day unattributed when sessions claim more than the day", () => {
    const n = normalize(claude, unified, new Map(), {
      cwds,
      days: new Map([["2026-12-01", { sessions: [session("rollout-1", 90, 20, 11)] }]]),
    });
    const codex = n.facts.filter((f) => f.agent === "codex");
    expect(codex).toEqual([expect.objectContaining({ projectId: "codex:__unattributed__", input: 80, cost: 10 })]);
  });

  it("splits a multi-model session's cost by each model's price that day", () => {
    const n = normalize(
      { daily: [] },
      {
        daily: [
          {
            period: "2026-12-01",
            agents: [
              {
                agent: "codex",
                totalCost: 4,
                modelBreakdowns: [
                  { modelName: "big", inputTokens: 10, cost: 3 },
                  { modelName: "small", inputTokens: 10, cost: 1 },
                ],
              },
            ],
          },
        ],
      },
      new Map(),
      {
        cwds,
        days: new Map([
          [
            "2026-12-01",
            {
              sessions: [
                {
                  sessionId: "rollout-1",
                  sessionFile: "rollout-1",
                  costUSD: 4,
                  models: { big: { inputTokens: 10 }, small: { inputTokens: 10 } },
                },
              ],
            },
          ],
        ]),
      },
    );
    const byModel = Object.fromEntries(n.facts.map((f) => [f.model, f.cost]));
    expect(byModel).toEqual({ big: 3, small: 1 });
    expect(n.projects.map((p) => p.id)).toEqual(["-home-me-repo-a"]);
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
    expect(a.projectId).toBe("-home-me-repo-a");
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
