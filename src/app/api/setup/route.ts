import { NextResponse } from "next/server";
import { hashToken, newSecret, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertOrigin, cleanText, clientKey, jsonError, logSafe, rateLimit } from "@/lib/guard";
import { openSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    if (!rateLimit(`setup:${clientKey(request)}`, 5, 60 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }

    const body = (await request.json().catch(() => null)) as { names?: unknown } | null;
    if (!body || !Array.isArray(body.names) || body.names.length !== 4) {
      return jsonError(400, "写下四个人的名字");
    }
    const names = body.names.map((name) => cleanText(name, 8));
    if (names.some((name) => !name)) return jsonError(400, "每个名字写一到八个字");

    const existing = await sql<{ id: number }>("select id from household where id = 1");
    if (existing.length > 0) return jsonError(409, "家里已经建好了，请打开原来的晚饭页面");

    const token = newSecret();
    try {
      await sql("insert into household (id, link_hash) values (1, $1)", [hashToken(token)]);
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
      if (code === "23505") return jsonError(409, "家里已经建好了，请打开原来的晚饭页面");
      throw error;
    }

    for (let slot = 1; slot <= 4; slot += 1) {
      await sql("update members set name = $1 where slot = $2", [names[slot - 1], slot]);
    }

    const session = newSecret();
    await openSession(session);
    const response = NextResponse.json(
      { token },
      { headers: { "cache-control": "no-store" } },
    );
    response.cookies.set(sessionCookieName, session, sessionCookieOptions());
    return response;
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没设好，过一会儿再试试");
  }
}
