import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const sessionCookieName = "dinner_session";
const sessionDays = 400;

export function newSalt(): string {
  return randomBytes(16).toString("hex");
}

export function hashCode(code: string, salt: string): string {
  return scryptSync(code, salt, 32).toString("hex");
}

export function codesMatch(code: string, salt: string, expectedHex: string): boolean {
  const actual = scryptSync(code, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function newSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * sessionDays,
  };
}
