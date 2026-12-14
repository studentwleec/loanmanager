import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { getCurrentUser } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import { getSupabaseEnv } from "@/lib/supabase/env";

import { LocalLoginForm } from "./local-login-form";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

function safeNext(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return "/dashboard";
  }
  return candidate;
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const local = isDevSqlite();
  const env = getSupabaseEnv();
  if (!local && !env.configured) redirect("/setup");

  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const params = await searchParams;
  const next = safeNext(params.next);
  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <main className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy-950 px-12 py-10 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -top-32 -right-24 size-[30rem] rounded-full bg-brand-600/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-emerald-500/10 blur-3xl"
          aria-hidden="true"
        />

        <BrandMark size="lg" light />

        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold tracking-[0.24em] text-brand-300 uppercase">
            Gestión de cartera
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">
            Control total de tus préstamos, cuotas y cobros.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-navy-200">
            Capital, ganancias, renovaciones y recibos en un solo lugar.
            Diseñado para negocios de préstamos con cuotas semanales.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-navy-100">
            {[
              "Cálculos financieros exactos al centavo",
              "Cobros parciales y recibos con código único",
              "Renovaciones controladas desde la cuota 8",
              "Contabilidad separada: capital, contrato y ganancia",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <ShieldCheck className="size-4 shrink-0 text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-navy-400">
          © {new Date().getFullYear()} LoanManager Pro. Acceso restringido.
        </p>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="lg:hidden">
            <BrandMark size="lg" />
          </div>

          <div className="mt-8 lg:mt-0">
            <h2 className="text-2xl font-semibold tracking-tight text-navy-900">
              Bienvenido de nuevo
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Ingresa con la cuenta que te asignó el administrador.
            </p>
          </div>

          {message ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
              {message}
            </div>
          ) : null}

          <div className="mt-6">
            {local ? (
              <LocalLoginForm next={next} error={error} />
            ) : (
              <LoginForm next={next} />
            )}
          </div>

          {local ? (
            <p className="mt-6 text-xs leading-relaxed text-slate-500">
              En modo local no se envían correos. Si olvidas tu contraseña, otro
              administrador puede restablecerla desde Usuarios.
            </p>
          ) : (
            <div className="mt-6 flex items-center justify-between text-sm">
              <Link
                href="/forgot-password"
                className="font-medium text-brand-700 hover:text-brand-800"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
          )}

          <p className="mt-8 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
            No hay registro público. Si necesitas acceso, solicita al
            administrador que cree tu usuario.
          </p>
        </div>
      </section>
    </main>
  );
}
