/**
 * Acceso centralizado a las variables de entorno de Supabase.
 *
 * La aplicación nunca debe fallar al importarse si faltan las credenciales:
 * las páginas de configuración y el proxy consultan `configured` y muestran
 * instrucciones claras en lugar de lanzar errores opacos.
 */

export interface SupabaseEnv {
  url: string;
  anonKey: string;
  serviceRoleKey: string | null;
  configured: boolean;
}

export function getSupabaseEnv(): SupabaseEnv {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() || null;

  return {
    url,
    anonKey,
    serviceRoleKey,
    configured: Boolean(url && anonKey),
  };
}

export function assertSupabaseEnv(): SupabaseEnv & { configured: true } {
  const env = getSupabaseEnv();
  if (!env.configured) {
    throw new Error(
      "Supabase no está configurado. Copia .env.example a .env.local y completa " +
        "NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return env as SupabaseEnv & { configured: true };
}
