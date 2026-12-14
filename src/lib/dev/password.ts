import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** Contraseñas locales: scrypt con sal aleatoria, sin dependencias externas. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  if (expectedBuffer.length !== actual.length) return false;
  return timingSafeEqual(actual, expectedBuffer);
}
