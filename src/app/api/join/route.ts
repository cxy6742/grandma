import { NextResponse } from "next/server";
import { hashToken, newSecret, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertOrigin, clientKey, jsonError, logSafe, rateLimit } from "@/lib/guard";
import { openSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const names = ["爸爸", "妈妈", "妹妹", "奶奶"];

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    if (!rateLimit(`join:${clientKey(request)}`, 30, 10 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }

    const existing = await sql<{ id: number }>("select id from household where id = 1");
    if (existing.length === 0) {
      try {
        await sql("insert into household (id, link_hash) values (1, $1)", [hashToken(newSecret())]);
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
        if (code !== "23505") throw error;
      }
    }

    for (let slot = 1; slot <= names.length; slot += 1) {
      await sql("update members set name = $1 where slot = $2", [names[slot - 1], slot]);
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
