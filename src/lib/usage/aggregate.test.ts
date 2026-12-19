import { describe, expect, it } from "vitest";

import {
  OTHER_KEY,
  assignSlots,
  cacheHitRate,
  dailyTotals,
  delta,
  filterDimensions,
  groupBy,
  stackedDaily,
  summarize,
  topKeys,
  topWithOther,
} from "./aggregate";
import { parseFilters } from "./filters";
import type { Fact } from "./types";

function fact(p: Partial<Fact>): Fact {
  return {
    date: "2026-12-01",
    agent: "claude",
    projectId: "claude:a",
    model: "m1",
    input: 0,
    output: 0,
    cacheCreate: 0,
    cacheRead: 0,
    reasoning: 0,
    cost: 0,
    ...p,
  };
}

const facts: Fact[] = [
  fact({ date: "2026-12-01", projectId: "claude:a", cost: 5, input: 10, cacheRead: 90 }),
  fact({ date: "2026-12-01", projectId: "claude:b", cost: 1, output: 5 }),
  fact({ date: "2026-12-03", projectId: "claude:a", model: "m2", cost: 2, input: 20 }),
  fact({ date: "2026-12-03", projectId: "codex:__unattributed__", agent: "codex", cost: 3, input: 30 }),
];

describe("summarize", () => {
  it("sums cost and tokens and counts distinct days and projects", () => {
    const t = summarize(facts);
    expect(t.cost).toBe(11);
    expect(t.tokens).toBe(155);
    expect(t.activeDays).toBe(2);
    expect(t.projects).toBe(3);
  });

  it("computes the cache hit rate over prompt tokens", () => {
    expect(cacheHitRate({ input: 10, cacheCreate: 0, cacheRead: 90 })).toBe(0.9);
    expect(cacheHitRate({ input: 0, cacheCreate: 0, cacheRead: 0 })).toBeNull();
  });
});

describe("delta", () => {
  it("is relative, and null without a baseline", () => {
    expect(delta(15, 10)).toBe(0.5);
    expect(delta(5, 0)).toBeNull();
    expect(delta(5, null)).toBeNull();
  });
});

describe("filterDimensions", () => {
  it("treats empty lists as all and combines dimensions with AND", () => {
    const all = parseFilters(new URLSearchParams());
    expect(filterDimensions(facts, all)).toHaveLength(4);
    const some = parseFilters(new URLSearchParams("agents=claude&models=m1"));
    expect(filterDimensions(facts, some).map((f) => f.projectId)).toEqual(["claude:a", "claude:b"]);
  });
});

describe("dailyTotals", () => {
  it("zero-fills days without usage", () => {
    const range = { from: "2026-11-30", to: "2026-12-03" };
    expect(dailyTotals(facts, range, "cost")).toEqual([0, 6, 0, 5]);
  });
});

describe("groupBy / topWithOther", () => {
  it("ranks groups and folds the tail into Other", () => {
    const rows = groupBy(facts, (f) => f.projectId);
    expect(rows.map((r) => r.key)).toEqual(["claude:a", "codex:__unattributed__", "claude:b"]);
    expect(rows[0].activeDays).toBe(2);
    expect(rows[0].lastDate).toBe("2026-12-03");
    expect(topWithOther(rows, 1, "cost")).toEqual([
      { key: "claude:a", value: 7 },
      { key: OTHER_KEY, value: 4 },
    ]);
  });
});

describe("stackedDaily", () => {
  it("keeps the top N series and puts Other last", () => {
    const s = stackedDaily(facts, { from: "2026-12-01", to: "2026-12-03" }, "cost", (f) => f.projectId, 1);
    expect(s.dates).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(s.series.map((x) => x.key)).toEqual(["claude:a", OTHER_KEY]);
    expect(s.series[0].values).toEqual([5, 0, 2]);
    expect(s.series[1].values).toEqual([1, 0, 3]);
  });
});

describe("assignSlots", () => {
  it("keeps owned slots when the visible set changes", () => {
    const order = ["a", "b", "c", "d"];
    const full = assignSlots(order, ["a", "b", "c"], 3);
    const filtered = assignSlots(order, ["c"], 3);
    expect(full.get("c")).toBe(2);
    expect(filtered.get("c")).toBe(2);
  });

  it("lends a free slot to keys outside the owned set", () => {
    const slots = assignSlots(["a", "b", "c", "d"], ["b", "d", OTHER_KEY], 3);
    expect(slots.get("b")).toBe(1);
    expect(slots.get("d")).toBe(0);
    expect(slots.has(OTHER_KEY)).toBe(false);
  });
});

describe("topKeys", () => {
  it("returns the largest non-zero keys", () => {
    const withZero = [...facts, fact({ projectId: "claude:zero", cost: 0, input: 1 })];
    expect(topKeys(withZero, (f) => f.projectId, "cost", 2)).toEqual(["claude:a", "codex:__unattributed__"]);
    expect(topKeys(withZero, (f) => f.projectId, "cost", 10)).not.toContain("claude:zero");
  });
});

