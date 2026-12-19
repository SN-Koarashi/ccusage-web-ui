import { describe, expect, it } from "vitest";

import { addDays, daysBetween, eachDay, todayIn } from "./dates";
import { parseFilters, previousRange, resolveRange, serializeFilters } from "./filters";

describe("dates", () => {
  it("steps across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(eachDay("2026-12-30", "2027-01-02")).toHaveLength(4);
  });

  it("reads today in a given timezone", () => {
    const now = new Date("2026-12-19T17:30:00Z");
    expect(todayIn("Asia/Taipei", now)).toBe("2026-12-20");
    expect(todayIn("America/Los_Angeles", now)).toBe("2026-12-19");
  });
});

describe("parseFilters / serializeFilters", () => {
  it("defaults to 30 days, cost, everything", () => {
    const f = parseFilters(new URLSearchParams());
    expect(f).toEqual({ range: "30d", agents: [], projects: [], models: [], metric: "cost" });
    expect(serializeFilters(f).toString()).toBe("");
  });

  it("round-trips a full set", () => {
    const query = "range=custom&from=2026-12-01&to=2026-12-10&agents=claude&projects=claude%3A-home-a%2Cb&metric=tokens";
    const f = parseFilters(new URLSearchParams(query));
    expect(f.projects).toEqual(["claude:-home-a", "b"]);
    expect(parseFilters(serializeFilters(f))).toEqual(f);
  });

  it("falls back on bad input and swaps a reversed custom range", () => {
    expect(parseFilters(new URLSearchParams("range=custom&from=x")).range).toBe("30d");
    expect(parseFilters(new URLSearchParams("range=bogus")).range).toBe("30d");
    const f = parseFilters(new URLSearchParams("range=custom&from=2026-12-10&to=2026-12-01"));
    expect([f.from, f.to]).toEqual(["2026-12-01", "2026-12-10"]);
  });
});

describe("resolveRange / previousRange", () => {
  const today = "2026-12-19";
  const f = (q: string) => parseFilters(new URLSearchParams(q));

  it("resolves presets ending today", () => {
    expect(resolveRange(f("range=7d"), today, null)).toEqual({ from: "2026-12-13", to: today });
    expect(resolveRange(f("range=mtd"), today, null)).toEqual({ from: "2026-12-01", to: today });
    expect(resolveRange(f("range=all"), today, "2026-05-27")).toEqual({ from: "2026-05-27", to: today });
  });

  it("compares against the equally long period before", () => {
    const filters = f("range=7d");
    const range = resolveRange(filters, today, null);
    expect(previousRange(filters, range)).toEqual({ from: "2026-12-06", to: "2026-12-12" });
    expect(previousRange(f("range=all"), range)).toBeNull();
  });
});
