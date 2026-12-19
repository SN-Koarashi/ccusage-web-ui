import { open, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Codex writes one rollout file per session, `rollout-<time>-<uuid>.jsonl`,
 * under `$CODEX_HOME/sessions/YYYY/MM/DD/` (or `archived_sessions/`). Its first
 * line is a `session_meta` record whose `payload.cwd` is the folder the
 * session ran in. ccusage reports sessions by that file name, so this index
 * maps file name → cwd. Only `cwd` is read; nothing else leaves the file.
 */

const ROLLOUT = /^rollout-.+\.jsonl$/;
const CHUNK = 64 * 1024;
/** The first line embeds Codex's system prompt; stop if it is absurdly long. */
const MAX_HEAD = 8 * 1024 * 1024;
/** session_meta is the first line; allow a few lines in case that changes. */
const MAX_LINES = 5;
const READ_CONCURRENCY = 16;

export function codexHome(): string {
  return process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
}

// File → cwd. The session_meta line never changes once written, so a found cwd
// is kept for the life of the process; misses are retried on the next load.
const g = globalThis as typeof globalThis & { __codexCwds?: Map<string, string> };
const cwdCache: Map<string, string> = (g.__codexCwds ??= new Map());

function cwdOf(line: string): string | null {
  try {
    const record = JSON.parse(line) as { type?: unknown; payload?: { cwd?: unknown } };
    if (record.type === "session_meta" && typeof record.payload?.cwd === "string" && record.payload.cwd) {
      return record.payload.cwd;
    }
  } catch {
    // Partial or foreign line: not a session_meta record.
  }
  return null;
}

/** cwd from the session_meta record at the top of a rollout file, if any. */
export async function readRolloutCwd(file: string): Promise<string | null> {
  const handle = await open(/*turbopackIgnore: true*/ file, "r");
  try {
    const buffer = Buffer.alloc(CHUNK);
    let pending = "";
    let position = 0;
    let lines = 0;
    while (position < MAX_HEAD) {
      const { bytesRead } = await handle.read(buffer, 0, CHUNK, position);
      if (bytesRead === 0) break;
      position += bytesRead;
      pending += buffer.toString("utf8", 0, bytesRead);
      let newline: number;
      while ((newline = pending.indexOf("\n")) >= 0) {
        const cwd = cwdOf(pending.slice(0, newline));
        if (cwd) return cwd;
        if (++lines >= MAX_LINES) return null;
        pending = pending.slice(newline + 1);
      }
    }
    // A file still being written may lack its first newline.
    return cwdOf(pending);
  } finally {
    await handle.close();
  }
}

async function rolloutFiles(home: string): Promise<string[]> {
  const files: string[] = [];
  for (const dir of ["sessions", "archived_sessions"]) {
    // Paths under the user's home: keep the build tracer out of them.
    const root = path.join(/*turbopackIgnore: true*/ home, dir);
    try {
      const entries = await readdir(/*turbopackIgnore: true*/ root, {
        recursive: true,
        withFileTypes: true,
      });
      for (const e of entries) {
        if (e.isFile() && ROLLOUT.test(e.name)) files.push(path.join(e.parentPath, e.name));
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return files;
}

/** Rollout file name without `.jsonl` (ccusage's `sessionFile`) → cwd. */
export async function codexSessionCwds(home = codexHome()): Promise<Map<string, string>> {
  const files = await rolloutFiles(home);
  const result = new Map<string, string>();
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const file = files[next++];
      let cwd = cwdCache.get(file) ?? null;
      if (!cwd) {
        cwd = await readRolloutCwd(file).catch(() => null);
        if (cwd) cwdCache.set(file, cwd);
      }
      if (cwd) result.set(path.basename(file, ".jsonl"), cwd);
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, files.length) }, worker));
  return result;
}
