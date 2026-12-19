import { accessSync, constants, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { CostMode, SettingsErrors, UserSettings } from "@/lib/usage/types";

/**
 * Settings saved from the UI live in one JSON file under DATA_DIR
 * (default ./.data; in Docker a mounted volume). Environment variables stay
 * the defaults; a saved value overrides its variable.
 */

const COST_MODES: readonly CostMode[] = ["auto", "calculate", "display"];
const MAX_ALIASES = 1000;
const MAX_TTL = 86_400;

export function settingsPath(): string {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), ".data");
  return path.join(dir, "settings.json");
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type Validation =
  | { ok: true; value: UserSettings; reset: (keyof UserSettings)[] }
  | { ok: false; errors: SettingsErrors };

/**
 * Validate a settings patch. A field set to null resets it to its default;
 * an absent field is left as it is.
 */
export function validateSettings(input: unknown): Validation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { timezone: "invalid" } };
  }
  const raw = input as Record<string, unknown>;
  const value: UserSettings = {};
  const reset: (keyof UserSettings)[] = [];
  const errors: SettingsErrors = {};

  const take = <K extends keyof UserSettings>(key: K, check: (v: unknown) => UserSettings[K] | undefined) => {
    if (!(key in raw)) return;
    if (raw[key] === null) {
      reset.push(key);
      return;
    }
    const v = check(raw[key]);
    if (v === undefined) errors[key] = "invalid";
    else value[key] = v;
  };

  take("timezone", (v) => (typeof v === "string" && isValidTimezone(v) ? v : undefined));
  take("mode", (v) => (COST_MODES.includes(v as CostMode) ? (v as CostMode) : undefined));
  take("offline", (v) => (typeof v === "boolean" ? v : undefined));
  take("cacheTtlSeconds", (v) =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_TTL ? v : undefined,
  );
  take("projectAliases", (v) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > MAX_ALIASES) return undefined;
    const out: Record<string, string> = {};
    for (const [key, name] of entries) {
      if (typeof name !== "string" || key.length > 1000) return undefined;
      const trimmed = name.trim().slice(0, 120);
      // An empty name removes the alias.
      if (trimmed) out[key] = trimmed;
    }
    return out;
  });

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value, reset };
}

let cached: { mtimeMs: number; file: string; value: UserSettings } | null = null;

/** Saved overrides; {} when the file is missing or unreadable. Re-read only when it changes. */
export function readSettings(): UserSettings {
  const file = settingsPath();
  try {
    const { mtimeMs } = statSync(/*turbopackIgnore: true*/ file);
    if (cached && cached.file === file && cached.mtimeMs === mtimeMs) return cached.value;
    const parsed = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as unknown;
    const result = validateSettings(parsed);
    // A hand-edited file with a bad field: keep what is valid, ignore the rest.
    const value = result.ok ? result.value : salvage(parsed);
    cached = { mtimeMs, file, value };
    return value;
  } catch {
    return {};
  }
}

function salvage(parsed: unknown): UserSettings {
  if (typeof parsed !== "object" || parsed === null) return {};
  const out: UserSettings = {};
  for (const [key, v] of Object.entries(parsed)) {
    const one = validateSettings({ [key]: v });
    if (one.ok) Object.assign(out, one.value);
  }
  return out;
}

/** Apply a validated patch and write the file atomically. */
export function writeSettings(patch: UserSettings, reset: (keyof UserSettings)[]): UserSettings {
  const next: UserSettings = { ...readSettings(), ...patch };
  for (const key of reset) delete next[key];
  const file = settingsPath();
  mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(/*turbopackIgnore: true*/ tmp, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(/*turbopackIgnore: true*/ tmp, file);
  cached = null;
  return next;
}

/** Whether the settings file could be written (its directory exists or can be made). */
export function isWritable(): boolean {
  const dir = path.dirname(settingsPath());
  try {
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    accessSync(/*turbopackIgnore: true*/ dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
