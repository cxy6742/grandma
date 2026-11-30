import { NextResponse } from "next/server";
import { isSecret } from "@/lib/auth";
import { dinnerDay } from "@/lib/day";
import { sql } from "@/lib/db";
import { clientKey, jsonError, logSafe, rateLimit } from "@/lib/guard";
import { readTapToken } from "@/lib/tap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("a") ?? "";
    if (!rateLimit(`tap-read:${clientKey(request)}`, 60, 10 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }
    const tap = await readTapToken(token);
    if (!tap) return jsonError(404, "这个提醒已经过了");
    return NextResponse.json(tap, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没打开，过一会儿再试试");
  }
}

export async function POST(request: Request) {
  try {
    if (!rateLimit(`tap:${clientKey(request)}`, 30, 10 * 60 * 1000)) {
      return jsonError(429, "试得太勤了，过一会儿再来");
    }
    const body = (await request.json().catch(() => null)) as {
      actionToken?: unknown;
      coming?: unknown;
    } | null;
    if (!body || !isSecret(body.actionToken)) return jsonError(404, "这个提醒已经过了");
    if (body.coming !== "home" && body.coming !== "out") return jsonError(400, "先说回不回家");
    const tap = await readTapToken(body.actionToken);
    if (!tap) return jsonError(404, "这个提醒已经过了");
    await sql(
      `insert into meals (day, slot, coming, wish, updated_at)
       values ($1, $2, $3, '', now())
       on conflict (day, slot) do update
       set coming = excluded.coming,
           wish = case when excluded.coming = 'home' then meals.wish else '' end,
           updated_at = now()`,
      [dinnerDay(), tap.slot, body.coming],
    );
    return NextResponse.json({ ok: true, name: tap.name }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没记下，过一会儿再试试");
  }
}
