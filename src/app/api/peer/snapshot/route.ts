import type { NextRequest } from "next/server";

import { getServerConfig } from "@/server/config";
import { getSnapshot, toPeerSnapshot } from "@/server/ccusage/usageService";
import { isAllowedPeer } from "@/server/peers/access";
import type { UsageErrorPayload } from "@/lib/usage/types";

/**
 * GET /api/peer/snapshot?refresh=1
 *
 * For other dashboards that list this one in PEERS: this machine's whole
 * snapshot (facts, projects, sessions, blocks) as JSON, from the same cache
 * as /api/usage. Only this machine's own data, never what it merged from its
 * peers, so two dashboards that pull each other count nothing twice. Only
 * loopback and the hosts in this server's PEERS are let in.
 */
export async function GET(request: NextRequest) {
  const config = getServerConfig();
  if (!(await isAllowedPeer(request.headers, config.peers))) {
    return Response.json(
      { error: "forbidden: add this caller's address to PEERS on the dashboard it asks" } satisfies UsageErrorPayload,
      { status: 403 },
    );
  }

  try {
    const force = request.nextUrl.searchParams.get("refresh") === "1";
    return Response.json(toPeerSnapshot(await getSnapshot({ force })), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[api/peer/snapshot]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, { status: 500 });
  }
}
