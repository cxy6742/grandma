import { hashToken, isSecret, newSecret } from "./auth";
import { dinnerDay } from "./day";
import { sql } from "./db";

export async function issueTapToken(slot: number): Promise<string> {
  const token = newSecret();
  const day = dinnerDay();
  const expiresAt = new Date(`${day}T16:00:00.000Z`).toISOString();
  await sql("delete from action_tokens where expires_at < now()");
  await sql(
    "insert into action_tokens (token_hash, slot, day, expires_at) values ($1, $2, $3, $4)",
    [hashToken(token), slot, day, expiresAt],
  );
  return token;
}

export async function readTapToken(token: string): Promise<{ slot: number; name: string } | null> {
  if (!isSecret(token)) return null;
  const rows = await sql<{ slot: number; name: string }>(
    `select action_tokens.slot, members.name
     from action_tokens
     join members on members.slot = action_tokens.slot
     where action_tokens.token_hash = $1
       and action_tokens.day = $2
       and action_tokens.expires_at > now()`,
    [hashToken(token), dinnerDay()],
  );
  const row = rows[0];
  if (!row) return null;
  return { slot: Number(row.slot), name: row.name };
}
