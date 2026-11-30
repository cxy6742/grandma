import { NextResponse } from "next/server";
import { codesMatch, newSessionToken, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  assertOrigin,
  clientKey,
  isCode,
  jsonError,
  logSafe,
  rateLimit,
} from "@/lib/guard";
import { openSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    if (!rateLimit(`login:${clientKey(request)}`, 10, 10 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }

    const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
    if (!body || !isCode(body.code)) return jsonError(400, "口令是四位数字");

    const rows = await sql<{ code_salt: string; code_hash: string }>(
      "select code_salt, code_hash from household where id = 1",
    );
    const household = rows[0];
    if (!household) return jsonError(409, "还没设口令");
    if (!codesMatch(body.code, household.code_salt, household.code_hash)) {
      return jsonError(401, "口令不对，再试一次");
    }

    const token = newSessionToken();
    await openSession(token);
    const response = NextResponse.json(
      { ok: true },
      { headers: { "cache-control": "no-store" } },
    );
    response.cookies.set(sessionCookieName, token, sessionCookieOptions());
    return response;
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没进去，过一会儿再试试");
  }
}
