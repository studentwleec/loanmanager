import "server-only";

import { cookies } from "next/headers";

import type { CurrentUser } from "@/lib/types";
import { devGet } from "./db";
import type { DevUserRow } from "./rows";
import {
  createSessionToken,
  devSessionCookieOptions,
  DEV_COOKIE,
  verifySessionToken,
} from "./session-token";

export async function getDevCurrentUser(): Promise<CurrentUser | null> {
  const store = await cookies();
  const token = store.get(DEV_COOKIE)?.value;
  const session = verifySessionToken(token);
  if (!session) return null;

  const user = devGet<DevUserRow>("select * from users where id = ?", session.userId);
  if (!user || user.status !== "active") return null;

  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    phone: user.phone,
    role: user.role_code,
    role_id: user.role_code === "admin" ? 1 : 2,
    status: user.status,
  };
}

export async function createDevSession(userId: string) {
  const store = await cookies();
  store.set(DEV_COOKIE, createSessionToken(userId), devSessionCookieOptions());
}

export async function destroyDevSession() {
  const store = await cookies();
  store.delete(DEV_COOKIE);
}

