import { hashToken } from "./auth";
import { sql } from "./db";

export async function openSession(token: string) {
  await sql("delete from sessions where expires_at < now()");
  await sql(
    "insert into sessions (token_hash, expires_at) values ($1, now() + interval '400 days')",
    [hashToken(token)],
  );
}
