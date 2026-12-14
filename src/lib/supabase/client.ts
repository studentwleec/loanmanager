"use client";

import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "./env";

let client: ReturnType<typeof createBrowserClient> | null = null;

/** Cliente de navegador para login y recuperación de contraseña. */
export function createSupabaseBrowserClient() {
  if (client) return client;
  const env = getSupabaseEnv();
  if (!env.configured) {
    throw new Error("Supabase no está configurado.");
  }
  client = createBrowserClient(env.url, env.anonKey);
  return client;
}
