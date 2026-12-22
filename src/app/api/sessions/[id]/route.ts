import type { NextRequest } from "next/server";

import { getSessionDetail } from "@/server/ccusage/usageService";
import type { UsageErrorPayload } from "@/lib/usage/types";

/** GET /api/sessions/<id>: every request of one Claude Code session, here or on a peer. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/sessions/[id]">) {
  const { id } = await ctx.params;
  try {
    const detail = await getSessionDetail(id);
    if (!detail) {
      return Response.json({ error: "unknown session" } satisfies UsageErrorPayload, { status: 404 });
    }
    return Response.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/sessions/id]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, { status: 500 });
  }
}
