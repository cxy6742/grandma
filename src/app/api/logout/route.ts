import { NextResponse } from "next/server";
import { hashToken, sessionCookieName, sessionCookieOptions } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertOrigin, jsonError, logSafe } from "@/lib/guard";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    const jar = await cookies();
    const token = jar.get(sessionCookieName)?.value ?? "";
    if (/^[a-f0-9]{64}$/.test(token)) {
      await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
    }
    const response = NextResponse.json(
      { ok: true },
      { headers: { "cache-control": "no-store" } },
    );
    response.cookies.set(sessionCookieName, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没退出，过一会儿再试试");
  }
}
