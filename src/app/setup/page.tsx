import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";

import { isDevSqlite } from "@/lib/dev/mode";
import { getSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Configuración inicial" };

const REQUIRED = [
  {
    key: "NEXT_PUBLIC_SUPABASE_URL",
    hint: "Settings → API → Project URL",
  },
  {
    key: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    hint: "Settings → API → Project API keys → anon public",
  },
  {
    key: "SUPABASE_SERVICE_ROLE_KEY",
    hint: "Settings → API → Project API keys → service_role (solo servidor)",
  },
];

export default function SetupPage() {
  if (isDevSqlite()) redirect("/dashboard");
  const env = getSupabaseEnv();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-12">
      <div className="card card-pad animate-rise">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
            <AlertTriangle className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-navy-900">
              Falta conectar la base de datos
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              LoanManager Pro usa Supabase (PostgreSQL + autenticación). Sigue
              estos pasos para poner el sistema en marcha.
            </p>
          </div>
        </div>

        <ol className="mt-7 space-y-5">
          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
              1
            </span>
            <div className="min-w-0">
              <p className="font-medium text-navy-900">
                Crea un proyecto en Supabase
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                Necesitas un proyecto con PostgreSQL y Auth habilitado. El plan
                gratuito es suficiente para empezar.
              </p>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Abrir Supabase <ExternalLink className="size-3.5" />
              </a>
            </div>
          </li>

          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
              2
            </span>
            <div className="min-w-0">
              <p className="font-medium text-navy-900">
                Aplica las migraciones
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                En el SQL Editor, ejecuta en orden los archivos de{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                  supabase/migrations/
                </code>{" "}
                (0001 a 0005), o usa la CLI:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-navy-950 p-3 text-xs text-navy-100">
{`supabase init
supabase link --project-ref TU_PROYECTO
supabase db push`}
              </pre>
            </div>
          </li>

          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
              3
            </span>
            <div className="min-w-0">
              <p className="font-medium text-navy-900">
                Configura las variables de entorno
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                Copia{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                  .env.example
                </code>{" "}
                a{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                  .env.local
                </code>{" "}
                y completa:
              </p>
              <ul className="mt-2 space-y-1.5">
                {REQUIRED.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-center gap-2">
                    {process.env[item.key] ? (
                      <CheckCircle2 className="size-4 text-emerald-600" />
                    ) : (
                      <span className="size-4 rounded-full border border-slate-300" />
                    )}
                    <code className="text-xs font-semibold text-navy-800">
                      {item.key}
                    </code>
                    <span className="text-xs text-slate-500">— {item.hint}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>

          <li className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
              4
            </span>
            <div className="min-w-0">
              <p className="font-medium text-navy-900">
                Crea el primer administrador
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                Reinicia el servidor y ejecuta:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-navy-950 p-3 text-xs text-navy-100">
{`npm run bootstrap -- --email=admin@negocio.com \\
  --password=Secreta123 --name="Ana Pérez"`}
              </pre>
              <p className="mt-1.5 text-xs text-slate-500">
                El script crea el usuario de autenticación y su perfil con rol
                ADMIN. Si el correo ya existe, lo reutiliza y actualiza la
                contraseña. No hay registro público.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <p className="text-xs text-slate-500">
            Estado actual:{" "}
            {env.configured ? (
              <span className="font-semibold text-emerald-600">
                variables detectadas
              </span>
            ) : (
              <span className="font-semibold text-amber-600">
                configuración pendiente
              </span>
            )}
          </p>
          <Link href="/setup" className="btn-secondary btn-sm">
            Volver a comprobar
          </Link>
        </div>
      </div>
    </main>
  );
}
