import { NextResponse } from "next/server";
import { dinnerDay } from "@/lib/day";
import { sql } from "@/lib/db";
import {
  assertOrigin,
  cleanText,
  isSlot,
  jsonError,
  logSafe,
  requireSession,
} from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!assertOrigin(request)) return jsonError(403, "请从家里的页面打开");
    if (!(await requireSession())) return jsonError(401, "请从家里的晚饭页面打开");

    const body = (await request.json().catch(() => null)) as {
      slot?: unknown;
      name?: unknown;
      coming?: unknown;
      wish?: unknown;
    } | null;
    if (!body || !isSlot(body.slot)) return jsonError(400, "先选是哪一位");

    const hasName = body.name !== undefined;
    const hasComing = body.coming !== undefined;
    const hasWish = body.wish !== undefined;
    if (!hasName && !hasComing && !hasWish) return jsonError(400, "说一下今天回不回家");

    if (hasName) {
      const name = cleanText(body.name, 8);
      if (!name) return jsonError(400, "名字写一到八个字");
      await sql("update members set name = $1 where slot = $2", [name, body.slot]);
    }

    if (hasComing || hasWish) {
      const day = dinnerDay();
      if (body.coming === "unset") {
        await sql("delete from meals where day = $1 and slot = $2", [day, body.slot]);
      } else if (hasComing || hasWish) {
        const coming = body.coming;
        if (coming !== "home" && coming !== "out") {
          return jsonError(400, "先说回不回家");
        }
        const wishText = hasWish ? cleanText(body.wish, 40) : "";
        if (wishText === null) return jsonError(400, "想吃什么最多四十个字");
        const wish = coming === "home" ? wishText : "";
        await sql(
          `insert into meals (day, slot, coming, wish, updated_at)
           values ($1, $2, $3, $4, now())
           on conflict (day, slot) do update
           set coming = excluded.coming, wish = excluded.wish, updated_at = now()`,
          [day, body.slot, coming, wish],
        );
      }
    }

    return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没记下，过一会儿再试试");
  }
}
