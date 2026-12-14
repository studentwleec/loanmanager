import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { isDevSqlite } from "@/lib/dev/mode";
import { getDevCurrentUser } from "@/lib/dev/session";
import type { CurrentUser, RoleCode } from "@/lib/types";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: number;
  status: "active" | "inactive";
  roles: { code: RoleCode } | { code: RoleCode }[] | null;
}

function pickRole(roles: UserRow["roles"]): RoleCode | null {
  if (!roles) return null;
  if (Array.isArray(roles)) return roles[0]?.code ?? null;
  return roles.code ?? null;
}

/**
 * Devuelve el usuario autenticado con su rol, o null. Se memoriza por
 * petición para evitar consultas repetidas entre layout y páginas.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (isDevSqlite()) return getDevCurrentUser();
  const env = getSupabaseEnv();
  if (!env.configured) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("users")
    .select("id, email, full_name, phone, role_id, status, roles ( code )")
    .eq("id", user.id)
    .maybeSingle<UserRow>();

  if (error || !data) return null;

  const role = pickRole(data.roles);
  if (!role || data.status !== "active") return null;

  return {
    id: data.id,
    email: data.email,
    full_name: data.full_name,
    phone: data.phone,
    role_id: data.role_id,
    role,
    status: data.status,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard?denied=1");
  return user;
}

export function isAdmin(user: CurrentUser): boolean {
  return user.role === "admin";
}
