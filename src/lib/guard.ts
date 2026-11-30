import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { hashToken, sessionCookieName } from "./auth";
import { sql } from "./db";

const hits = new Map<string, { count: number; reset: number }>();

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const raw = forwarded || request.headers.get("x-real-ip") || "local";
  return raw.slice(0, 80);
}

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = hits.get(key);
  if (!current || current.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

export function assertOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jsonError(status: number, error: string) {
  return NextResponse.json(
    { error },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export function logSafe(error: unknown) {
  const message = error instanceof Error ? error.message : "unknown error";
  if (/postgres:\/\//i.test(message) || message.includes("DATABASE_URL")) return;
  console.error(message);
}

export async function requireSession(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(sessionCookieName)?.value ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const rows = await sql<{ token_hash: string }>(
    "select token_hash from sessions where token_hash = $1 and expires_at > now()",
    [hashToken(token)],
  );
  return rows.length > 0;
}

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]/g, "").trim();
  if (text.length > max) return null;
  return text;
}

export function isCode(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}$/.test(value);
}

export function isSlot(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4;
}
