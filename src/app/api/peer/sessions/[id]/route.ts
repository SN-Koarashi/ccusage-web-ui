import type { NextRequest } from "next/server";

import { getServerConfig } from "@/server/config";
import { getLocalSessionDetail } from "@/server/ccusage/usageService";
import { isAllowedPeer } from "@/server/peers/access";
import type { UsageErrorPayload } from "@/lib/usage/types";

/** GET /api/peer/sessions/<id>: every request of one session on this machine, for peers. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/peer/sessions/[id]">) {
  if (!(await isAllowedPeer(request.headers, getServerConfig().peers))) {
    return Response.json({ error: "forbidden" } satisfies UsageErrorPayload, { status: 403 });
  }
  const { id } = await ctx.params;
  try {
    const detail = await getLocalSessionDetail(id);
    if (!detail) {
      return Response.json({ error: "unknown session" } satisfies UsageErrorPayload, { status: 404 });
    }
    return Response.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/peer/sessions/id]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, { status: 500 });
  }
}
