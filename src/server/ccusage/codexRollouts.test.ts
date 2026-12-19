import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { codexSessionCwds, readRolloutCwd } from "./codexRollouts";

const meta = (cwd: string, padding = 0) =>
  JSON.stringify({
    timestamp: "2026-12-01T00:00:00Z",
    type: "session_meta",
    payload: { id: "x", cwd, base_instructions: { text: "p".repeat(padding) } },
  });

describe("codexSessionCwds", () => {
  let home: string;

  beforeAll(async () => {
    home = await mkdtemp(path.join(os.tmpdir(), "codex-home-"));
    const day = path.join(home, "sessions", "2026", "12", "01");
    await mkdir(day, { recursive: true });
    // First line far longer than one read chunk, like Codex's system prompt.
    await writeFile(path.join(day, "rollout-a.jsonl"), `${meta("/home/me/a", 200_000)}\n{"type":"event_msg"}\n`);
    // Still being written: no newline yet.
    await writeFile(path.join(day, "rollout-b.jsonl"), meta("/home/me/b"));
    await writeFile(path.join(day, "rollout-c.jsonl"), '{"type":"event_msg"}\n');
    await writeFile(path.join(day, "notes.jsonl"), meta("/home/me/ignored"));
  });

  afterAll(async () => {
    await rm(home, { recursive: true, force: true });
  });

  it("maps rollout file names to the cwd of their session_meta line", async () => {
    const cwds = await codexSessionCwds(home);
    expect(Object.fromEntries(cwds)).toEqual({ "rollout-a": "/home/me/a", "rollout-b": "/home/me/b" });
  });

  it("returns null when the file has no session_meta line", async () => {
    expect(await readRolloutCwd(path.join(home, "sessions/2026/12/01/rollout-c.jsonl"))).toBeNull();
  });

  it("returns an empty map when Codex was never used", async () => {
    expect((await codexSessionCwds(path.join(home, "missing"))).size).toBe(0);
  });
});
