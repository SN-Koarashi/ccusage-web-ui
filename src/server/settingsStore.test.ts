import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { applySettings, getEnvConfig } from "./config";
import { readSettings, validateSettings, writeSettings } from "./settingsStore";

describe("validateSettings", () => {
  it("accepts valid fields and trims aliases", () => {
    const r = validateSettings({
      timezone: "Asia/Taipei",
      mode: "calculate",
      offline: true,
      cacheTtlSeconds: 120,
      projectAliases: { "-home-a": "  A  ", "-home-b": "" },
    });
    expect(r).toEqual({
      ok: true,
      reset: [],
      value: {
        timezone: "Asia/Taipei",
        mode: "calculate",
        offline: true,
        cacheTtlSeconds: 120,
        projectAliases: { "-home-a": "A" },
      },
    });
  });

  it("reports each invalid field", () => {
    const r = validateSettings({ timezone: "Mars/Olympus", mode: "free", cacheTtlSeconds: -1, offline: "yes" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["cacheTtlSeconds", "mode", "offline", "timezone"]);
  });

  it("treats null as reset-to-default and ignores absent fields", () => {
    expect(validateSettings({ mode: null })).toEqual({ ok: true, value: {}, reset: ["mode"] });
  });

  it("rejects non-objects", () => {
    expect(validateSettings([]).ok).toBe(false);
    expect(validateSettings("x").ok).toBe(false);
  });
});

describe("settings file", () => {
  let dir: string;
  const saved = process.env.DATA_DIR;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "ccusage-web-"));
    process.env.DATA_DIR = dir;
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    if (saved === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = saved;
  });

  it("is empty when missing, then merges patches and resets", () => {
    expect(readSettings()).toEqual({});
    writeSettings({ mode: "display", cacheTtlSeconds: 5 }, []);
    writeSettings({ offline: true }, ["cacheTtlSeconds"]);
    expect(readSettings()).toEqual({ mode: "display", offline: true });
    expect(JSON.parse(readFileSync(path.join(dir, "settings.json"), "utf8"))).toEqual({ mode: "display", offline: true });
  });

  it("keeps the valid part of a hand-edited file", () => {
    writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ mode: "bogus", offline: true }));
    expect(readSettings()).toEqual({ offline: true });
  });
});

describe("applySettings", () => {
  it("overrides env defaults and merges aliases per key", () => {
    const base = { ...getEnvConfig(), projectAliases: new Map([["a", "Env A"], ["b", "Env B"]]) };
    const c = applySettings(base, { cacheTtlSeconds: 0, projectAliases: { b: "Saved B" } });
    expect(c.cacheTtlMs).toBe(0);
    expect([...c.projectAliases]).toEqual([["a", "Env A"], ["b", "Saved B"]]);
    expect(c.mode).toBe(base.mode);
  });
});
