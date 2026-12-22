import type { NextRequest } from "next/server";

import { getView, toSessionsPayload } from "@/server/ccusage/usageService";
import type { UsageErrorPayload } from "@/lib/usage/types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/sessions?since=YYYY-MM-DD&until=YYYY-MM-DD
 *
 * Claude Code sessions overlapping the range. Shares the usage snapshot, so
 * it is refreshed together with /api/usage. Includes peers' sessions (PEERS).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const since = params.get("since") ?? undefined;
  const until = params.get("until") ?? undefined;
  if ((since && !DATE.test(since)) || (until && !DATE.test(until))) {
    return Response.json({ error: "since/until must be YYYY-MM-DD" } satisfies UsageErrorPayload, {
      status: 400,
    });
  }

  try {
    const result = await getView();
    return Response.json(toSessionsPayload(result, { since, until }), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[api/sessions]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, { status: 500 });
  }
}
