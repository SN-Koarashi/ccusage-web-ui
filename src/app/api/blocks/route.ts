import { connection } from "next/server";

import { getSnapshot, toBlocksPayload } from "@/server/ccusage/usageService";
import type { UsageErrorPayload } from "@/lib/usage/types";

/** GET /api/blocks: Claude 5-hour billing blocks (gaps dropped), oldest first. */
export async function GET() {
  await connection();
  try {
    return Response.json(toBlocksPayload(await getSnapshot()), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[api/blocks]", error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message } satisfies UsageErrorPayload, { status: 500 });
  }
}
