import { connection, type NextRequest } from "next/server";

import { applySettings, getEnvConfig, type ServerConfig } from "@/server/config";
import { isWritable, readSettings, settingsPath, validateSettings, writeSettings } from "@/server/settingsStore";
import type { EffectiveSettings, SettingsPayload, UserSettings } from "@/lib/usage/types";

function toSettings(c: ServerConfig): EffectiveSettings {
  return {
    timezone: c.timezone,
    mode: c.mode,
    offline: c.offline,
    cacheTtlSeconds: Math.round(c.cacheTtlMs / 1000),
    projectAliases: Object.fromEntries(c.projectAliases),
  };
}

function payload(overrides: UserSettings): SettingsPayload {
  const env = getEnvConfig();
  return {
    effective: toSettings(applySettings(env, overrides)),
    defaults: toSettings(env),
    overrides,
    storage: { path: settingsPath(), writable: isWritable() },
  };
}

/**
 * Only this dashboard's own pages may change settings. A browser always sends
 * Origin on a PUT; a cross-site one must not match. Requests without Origin
 * (curl, scripts on this machine) cannot be forged by a web page.
 */
function sameOrigin(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** GET /api/settings: effective values, defaults, saved overrides. */
export async function GET() {
  await connection();
  return Response.json(payload(readSettings()), { headers: { "Cache-Control": "no-store" } });
}

/**
 * PUT /api/settings with a JSON patch. A field set to null goes back to its
 * default. 400 with per-field errors when something is invalid.
 */
export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ error: "expected application/json" }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }

  const result = validateSettings(body);
  if (!result.ok) return Response.json({ error: "invalid", fields: result.errors }, { status: 400 });

  try {
    const saved = writeSettings(result.value, result.reset);
    // The usage cache is keyed by these settings, so the next request reloads.
    return Response.json(payload(saved));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: `could not save settings: ${message}` }, { status: 500 });
  }
}
