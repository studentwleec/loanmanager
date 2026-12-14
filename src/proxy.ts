import { NextResponse, type NextRequest } from "next/server";

import { isDevSqlite, DEV_COOKIE } from "@/lib/dev/mode";
import { verifySessionToken } from "@/lib/dev/session-token";
import { updateSession } from "@/lib/supabase/session";

const PUBLIC_PREFIXES = [
  "/login",
  "/setup",
  "/auth",
  "/forgot-password",
  "/reset-password",
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Protección de rutas en el borde:
 *  - Sin configuración de Supabase -> /setup.
 *  - Sin sesión -> /login (guardando el destino).
 *  - Con sesión en /login -> /dashboard.
 *
 * La autorización real (rol y permisos) se valida de nuevo en el servidor
 * con `requireUser` / `requireAdmin` y en la base de datos con RLS.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isDevSqlite()) {
    const token = request.cookies.get(DEV_COOKIE)?.value;
    const session = verifySessionToken(token);

    if (pathname === "/setup") {
      return NextResponse.redirect(
        new URL(session ? "/dashboard" : "/login", request.url),
      );
    }

    if (!session && !isPublic(pathname)) {
      const url = new URL("/login", request.url);
      if (pathname !== "/") {
        url.searchParams.set("next", `${pathname}${search}`);
      }
      return NextResponse.redirect(url);
    }

    if (
      session &&
      (pathname === "/login" ||
        pathname === "/forgot-password" ||
        pathname === "/reset-password")
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.next({ request });
  }

  const { response, userId, configured } = await updateSession(request);

  if (!configured) {
    if (pathname === "/setup") return response;
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  if (pathname === "/setup") {
    return NextResponse.redirect(
      new URL(userId ? "/dashboard" : "/login", request.url),
    );
  }

  if (!userId && !isPublic(pathname)) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") {
      url.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(url);
  }

  if (userId && (pathname === "/login" || pathname === "/forgot-password")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2)$).*)",
  ],
};
