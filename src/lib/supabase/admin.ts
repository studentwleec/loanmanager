import "server-only";

import { createClient } from "@supabase/supabase-js";

import { assertSupabaseEnv } from "./env";

/**
 * Cliente con la service role key. Solo se usa en el servidor para tareas
 * administrativas (crear usuarios de auth, mantenimiento). Nunca debe
 * importarse desde un componente cliente.
 */
export function createSupabaseAdminClient() {
  const env = assertSupabaseEnv();
  if (!env.serviceRoleKey) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY. Es necesaria para administrar usuarios.",
    );
  }

  return createClient(env.url, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
