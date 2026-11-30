import { NextResponse } from "next/server";
import { isSlot, jsonError, logSafe, requireSession } from "@/lib/guard";
import { issueTapToken } from "@/lib/tap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!(await requireSession())) return jsonError(401, "请从家里的晚饭页面打开");
    const body = (await request.json().catch(() => null)) as { slot?: unknown } | null;
    if (!body || !isSlot(body.slot)) return jsonError(400, "先选是哪一位");
    const token = await issueTapToken(body.slot);
    return NextResponse.json({ token }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没打开，过一会儿再试试");
  }
}
