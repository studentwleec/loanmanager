import { createHmac, timingSafeEqual } from "node:crypto";

import { DEV_COOKIE } from "./mode";

export { DEV_COOKIE };

const DEFAULT_SECRET = "loanmanager-pro-dev-session-secret";
const MAX_AGE_SECONDS = 60 * 60 * 12;

function secret(): string {
  return process.env.DEV_SESSION_SECRET?.trim() || DEFAULT_SECRET;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

/** Crea un token de sesión firmado: userId.expiraMs.firma */
export function createSessionToken(userId: string, now = Date.now()): string {
  const expires = now + MAX_AGE_SECONDS * 1000;
  const payload = `${userId}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  now = Date.now(),
): { userId: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expiresRaw, signature] = parts;
  if (!userId || !expiresRaw || !signature) return null;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;

  const expected = sign(`${userId}.${expiresRaw}`);
  const a = Buffer.from(signature, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < now) return null;
  return { userId };
}

export const DEV_COOKIE_MAX_AGE = MAX_AGE_SECONDS;

export function devSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}
