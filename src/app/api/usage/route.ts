import type { NextRequest } from "next/server";

import { getSnapshot, toPayload } from "@/server/ccusage/usageService";
import type { UsageErrorPayload } from "@/lib/usage/types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function badRequest(error: string) {
  return Response.json({ error } satisfies UsageErrorPayload, { status: 400 });
}

/**
 * GET /api/usage?since=YYYY-MM-DD&until=YYYY-MM-DD&refresh=1
 *
 * Returns the whole fact table for the range; the browser does all filtering
 * and aggregation. `refresh=1` re-runs ccusage instead of using the cache.
 */
export async function GET(request: NextRequest) {
  // Reading the URL also makes this handler run per request, not at build.
  const params = request.nextUrl.searchParams;
  const since = params.get("since") ?? undefined;
  const until = params.get("until") ?? undefined;
  const force = params.get("refresh") === "1";

  if (since && !DATE.test(since)) return badRequest("since must be YYYY-MM-DD");
  if (until && !DATE.test(until)) return badRequest("until must be YYYY-MM-DD");

  try {
    const result = await getSnapshot({ force });
    return Response.json(toPayload(result, { since, until }), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[api/usage]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, {
      status: 500,
    });
  }
}
