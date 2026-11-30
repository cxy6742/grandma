import { NextResponse } from "next/server";
import { jsonError, logSafe, requireSession } from "@/lib/guard";
import { isPushEndpoint } from "@/lib/push";
import { publicVapidKey, saveSubscription } from "@/lib/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!(await requireSession())) return jsonError(401, "请从家里的晚饭页面打开");
    return NextResponse.json(
      { publicKey: await publicVapidKey() },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logSafe(error);
    return jsonError(500, "提醒还没准备好");
  }
}

export async function POST(request: Request) {
  try {
    if (!(await requireSession())) return jsonError(401, "请从家里的晚饭页面打开");
    const body = (await request.json().catch(() => null)) as {
      slot?: unknown;
      hour?: unknown;
      subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    } | null;
    const slot = body?.slot;
    const hour = body?.hour;
    const endpoint = body?.subscription?.endpoint;
    const p256dh = body?.subscription?.keys?.p256dh;
    const auth = body?.subscription?.keys?.auth;
    if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 1 || slot > 4) {
      return jsonError(400, "先选这台手机是哪一位");
    }
    if (typeof hour !== "number" || !Number.isInteger(hour) || hour < 15 || hour > 19) {
      return jsonError(400, "提醒时间选下午三点到七点");
    }
    if (typeof endpoint !== "string" || typeof p256dh !== "string" || typeof auth !== "string") {
      return jsonError(400, "这台手机还不能收提醒");
    }
    if (!isPushEndpoint(endpoint) || p256dh.length > 200 || auth.length > 200) {
      return jsonError(400, "这台手机的提醒方式还不支持");
    }
    await saveSubscription({ endpoint, p256dh, auth, slot, hour });
    return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    logSafe(error);
    return jsonError(500, "提醒没设上，过一会儿再试试");
  }
}
