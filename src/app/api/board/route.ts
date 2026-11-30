import { NextResponse } from "next/server";
import { dinnerDay, dinnerLabel, saidLabel } from "@/lib/day";
import { sql } from "@/lib/db";
import { jsonError, logSafe, requireSession } from "@/lib/guard";
import { summary, type Coming } from "@/lib/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MealRow = {
  slot: number;
  name: string;
  coming: string | null;
  wish: string | null;
  updated_at: Date | string | null;
};

function asComing(value: string | null): Coming {
  return value === "home" || value === "out" ? value : null;
}

function asIso(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function GET() {
  try {
    if (!(await requireSession())) return jsonError(401, "请从家里的晚饭页面打开");
    const day = dinnerDay();
    const rows = await sql<MealRow>(
      `select members.slot, members.name, meals.coming, meals.wish, meals.updated_at
       from members
       left join meals on meals.slot = members.slot and meals.day = $1
       order by members.slot`,
      [day],
    );
    const members = rows.map((row) => {
      const coming = asComing(row.coming);
      const saidAt = asIso(row.updated_at);
      return {
        slot: Number(row.slot),
        name: row.name,
        coming,
        wish: coming === "home" ? (row.wish ?? "") : "",
        saidAt: saidAt ? saidLabel(saidAt) : "",
      };
    });
    return NextResponse.json(
      {
        day,
        label: dinnerLabel(day),
        summary: summary(members.map((member) => member.coming)),
        members,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logSafe(error);
    return jsonError(500, "没看上，过一会儿再试试");
  }
}
