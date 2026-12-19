import { connection } from "next/server";

import { getServerConfig } from "@/server/config";
import { ccusageVersion } from "@/server/ccusage/runner";

/** Liveness plus a check that the ccusage binary can run. */
export async function GET() {
  await connection();
  try {
    const version = await ccusageVersion(getServerConfig());
    return Response.json({ status: "ok", ccusage: version });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ status: "error", error: message }, { status: 503 });
  }
}
