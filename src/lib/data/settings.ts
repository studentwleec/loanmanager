import "server-only";

import { cache } from "react";

import { DEFAULT_SETTINGS } from "@/lib/constants";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devGetSettings,
  devListActiveCollectors,
  devListUsers,
} from "@/lib/dev/read";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppUser, BusinessSettings, RoleCode } from "@/lib/types";

const FALLBACK: BusinessSettings = {
  id: 1,
  ...DEFAULT_SETTINGS,
  timezone: process.env.APP_TIMEZONE?.trim() || DEFAULT_SETTINGS.timezone,
  updated_at: new Date(0).toISOString(),
};

export const getSettings = cache(async (): Promise<BusinessSettings> => {
  if (isDevSqlite()) return devGetSettings();
  if (!getSupabaseEnv().configured) return FALLBACK;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("business_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (!data) return FALLBACK;
    return data as BusinessSettings;
  } catch {
    return FALLBACK;
  }
});

export interface CollectorOption {
  id: string;
  full_name: string;
  email: string;
  role: RoleCode;
  status: "active" | "inactive";
}

export async function listActiveCollectors(): Promise<CollectorOption[]> {
  if (isDevSqlite()) return devListActiveCollectors();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("users")
    .select("id, full_name, email, status, roles ( code )")
    .eq("status", "active")
    .order("full_name");

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const roles = row.roles as unknown as { code: RoleCode } | { code: RoleCode }[] | null;
    const role = Array.isArray(roles) ? roles[0]?.code : roles?.code;
    return {
      id: row.id as string,
      full_name: row.full_name as string,
      email: row.email as string,
      status: row.status as "active" | "inactive",
      role: (role ?? "collector") as RoleCode,
    };
  });
}

export interface UserWithRole extends AppUser {
  role_code: RoleCode;
  role_name: string;
}

export async function listUsers(): Promise<UserWithRole[]> {
  if (isDevSqlite()) return devListUsers();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("users")
    .select("*, roles ( code, name )")
    .order("full_name");

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const roles = row.roles as unknown as
      | { code: RoleCode; name: string }
      | { code: RoleCode; name: string }[]
      | null;
    const role = Array.isArray(roles) ? roles[0] : roles;
    return {
      ...(row as unknown as AppUser),
      role_code: (role?.code ?? "collector") as RoleCode,
      role_name: role?.name ?? "Cobrador",
    };
  });
}
