import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { jsonError, logSafe, requireSession } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await sql<{ id: number }>("select id from household where id = 1");
    const authed = rows.length > 0 && (await requireSession());
    return NextResponse.json(
      { needsSetup: rows.length === 0, authed },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没连上，过一会儿再试试");
  }
}
