import { NextResponse } from "next/server";
import { hashToken, isSecret, newSecret, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertOrigin, clientKey, jsonError, logSafe, rateLimit } from "@/lib/guard";
import { openSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    if (!rateLimit(`enter:${clientKey(request)}`, 30, 10 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }
    const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
    if (!body || !isSecret(body.token)) return jsonError(404, "这个页面不对");

    const rows = await sql<{ link_hash: string }>("select link_hash from household where id = 1");
    const household = rows[0];
    if (!household || household.link_hash !== hashToken(body.token)) {
      return jsonError(404, "这个页面不对");
    }

    const session = newSecret();
    await openSession(session);
    const response = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    response.cookies.set(sessionCookieName, session, sessionCookieOptions());
    return response;
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没打开，过一会儿再试试");
  }
}
