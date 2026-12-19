import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import type { ServerConfig } from "@/server/config";

interface Command {
  file: string;
  prefix: string[];
}

/**
 * ccusage ships a JS wrapper that spawns a per-platform native binary.
 * Call the binary directly to skip one process hop; fall back to the wrapper.
 */
export function resolveCcusage(config: ServerConfig): Command {
  if (config.ccusageBin) return { file: config.ccusageBin, prefix: [] };

  const modules = path.join(process.cwd(), "node_modules");
  const exe = process.platform === "win32" ? "ccusage.exe" : "ccusage";
  const native = path.join(
    modules,
    "@ccusage",
    `ccusage-${process.platform}-${process.arch}`,
    "bin",
    exe,
  );
  if (existsSync(/*turbopackIgnore: true*/ native)) return { file: native, prefix: [] };

  return {
    file: process.execPath,
    prefix: [path.join(modules, "ccusage", "src", "cli.js")],
  };
}

export class CcusageError extends Error {
  constructor(
    message: string,
    readonly args: string[],
    readonly stderr: string,
  ) {
    super(message);
    this.name = "CcusageError";
  }
}

function exec(config: ServerConfig, args: string[]): Promise<string> {
  const { file, prefix } = resolveCcusage(config);
  return new Promise((resolve, reject) => {
    // The binary is shipped via outputFileTracingIncludes; don't let the
    // tracer follow this dynamic path (it would pull in the whole project).
    execFile(
      /*turbopackIgnore: true*/ file,
      [...prefix, ...args],
      {
        timeout: config.runTimeoutMs,
        maxBuffer: 512 * 1024 * 1024,
        env: {
          ...process.env,
          NO_COLOR: "1",
          FORCE_COLOR: "0",
          // This dashboard runs ccusage on a schedule; don't report each run.
          CCUSAGE_TELEMETRY_DISABLED: "1",
        },
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr.trim().split("\n").slice(-5).join("\n");
          reject(
            new CcusageError(
              `ccusage ${args.join(" ")} failed: ${detail || error.message}`,
              args,
              stderr,
            ),
          );
          return;
        }
        resolve(stdout);
      },
    );
  });
}

/** Options every report command shares. */
function commonArgs(config: ServerConfig): string[] {
  const args = ["--json", "--timezone", config.timezone];
  if (config.offline) args.push("--offline");
  return args;
}

export async function runJson<T>(config: ServerConfig, args: string[]): Promise<T> {
  const full = [...args, ...commonArgs(config)];
  const stdout = await exec(config, full);
  try {
    return JSON.parse(stdout) as T;
  } catch {
    throw new CcusageError(
      `ccusage ${full.join(" ")} did not print JSON: ${stdout.slice(0, 200)}`,
      full,
      "",
    );
  }
}

export async function ccusageVersion(config: ServerConfig): Promise<string> {
  const out = await exec(config, ["--version"]);
  return out.trim().replace(/^ccusage\s+/, "");
}
