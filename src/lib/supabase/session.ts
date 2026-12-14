import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "./env";

export interface SessionResult {
  response: NextResponse;
  userId: string | null;
  configured: boolean;
}

/**
 * Refresca la sesión de Supabase y devuelve la respuesta con las cookies
 * actualizadas. Se ejecuta desde `src/proxy.ts` en cada petición.
 */
export async function updateSession(request: NextRequest): Promise<SessionResult> {
  const env = getSupabaseEnv();
  let response = NextResponse.next({ request });

  if (!env.configured) {
    return { response, userId: null, configured: false };
  }

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, userId: user?.id ?? null, configured: true };
}
