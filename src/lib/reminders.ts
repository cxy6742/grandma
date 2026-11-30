import { createHash } from "node:crypto";
import webpush from "web-push";
import { dinnerDay } from "./day";
import { sql } from "./db";
import { logSafe } from "./guard";
import { isPushEndpoint, shouldRemind } from "./push";
import { issueTapToken } from "./tap";

type SubscriptionRow = {
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  slot: number;
  hour: number;
  name: string;
};

type WebPushError = { statusCode?: number };

let keysReady: Promise<{ publicKey: string; privateKey: string }> | undefined;

async function vapidKeys() {
  keysReady ??= loadKeys().catch((error: unknown) => {
    keysReady = undefined;
    throw error;
  });
  return keysReady;
}

async function loadKeys() {
  const existing = await sql<{ public_key: string; private_key: string }>(
    "select public_key, private_key from vapid_keys where id = 1",
  );
  if (existing[0]) return { publicKey: existing[0].public_key, privateKey: existing[0].private_key };
  const generated = webpush.generateVAPIDKeys();
  try {
    await sql("insert into vapid_keys (id, public_key, private_key) values (1, $1, $2)", [
      generated.publicKey,
      generated.privateKey,
    ]);
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code !== "23505") throw error;
  }
  const stored = await sql<{ public_key: string; private_key: string }>(
    "select public_key, private_key from vapid_keys where id = 1",
  );
  const row = stored[0];
  if (!row) throw new Error("missing push keys");
  return { publicKey: row.public_key, privateKey: row.private_key };
}

export async function publicVapidKey() {
  return (await vapidKeys()).publicKey;
}

export async function saveSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  slot: number;
  hour: number;
}) {
  if (!isPushEndpoint(input.endpoint)) throw new Error("unsupported push service");
  const endpointHash = createHash("sha256").update(input.endpoint).digest("hex");
  await sql(
    `insert into push_subscriptions (endpoint_hash, endpoint, p256dh, auth_secret, slot, hour)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (endpoint_hash) do update
     set endpoint = excluded.endpoint,
         p256dh = excluded.p256dh,
         auth_secret = excluded.auth_secret,
         slot = excluded.slot,
         hour = excluded.hour`,
    [endpointHash, input.endpoint, input.p256dh, input.auth, input.slot, input.hour],
  );
}

export async function sendDueReminders(now = new Date()) {
  const day = dinnerDay(now);
  const rows = await sql<SubscriptionRow>(
    `select push_subscriptions.endpoint, push_subscriptions.p256dh, push_subscriptions.auth_secret,
            push_subscriptions.slot, push_subscriptions.hour, members.name
     from push_subscriptions
     join members on members.slot = push_subscriptions.slot
     where push_subscriptions.last_sent_day is null or push_subscriptions.last_sent_day <> $1::date`,
    [day],
  );
  const due = rows.filter((row) => shouldRemind(Number(row.hour), now));
  if (due.length === 0) return;
  const keys = await vapidKeys();
  webpush.setVapidDetails("mailto:dinner-board@localhost", keys.publicKey, keys.privateKey);
  for (const row of due) {
    if (!isPushEndpoint(row.endpoint)) continue;
    const actionToken = await issueTapToken(Number(row.slot));
    const payload = JSON.stringify({
      title: "今天回不回家吃饭",
      body: `${row.name}，点一下就行`,
      actionToken,
      slot: Number(row.slot),
      name: row.name,
    });
    try {
      await webpush.sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth_secret } },
        payload,
        { TTL: 60 * 60 * 4 },
      );
      await sql(
        "update push_subscriptions set last_sent_day = $1 where endpoint = $2",
        [day, row.endpoint],
      );
    } catch (error) {
      const status = (error as WebPushError).statusCode;
      if (status === 404 || status === 410) {
        await sql("delete from push_subscriptions where endpoint = $1", [row.endpoint]);
      } else {
        logSafe(error);
      }
    }
  }
}

const globalLoop = globalThis as { dinnerReminderLoop?: boolean };

export function startReminderLoop() {
  if (globalLoop.dinnerReminderLoop) return;
  globalLoop.dinnerReminderLoop = true;
  const tick = () => {
    void sendDueReminders().catch((error: unknown) => logSafe(error));
  };
  tick();
  setInterval(tick, 60_000);
}
