import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import { isDevSqlite } from "@/lib/dev/mode";
import { getSupabaseEnv } from "@/lib/supabase/env";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  if (isDevSqlite()) {
    redirect(
      `/login?message=${encodeURIComponent(
        "En modo local no se envían correos. Un administrador puede restablecer tu contraseña desde Usuarios.",
      )}`,
    );
  }
  const env = getSupabaseEnv();
  if (!env.configured) redirect("/setup");

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <BrandMark size="lg" />
        <div className="card card-pad mt-8">
          <h1 className="text-xl font-semibold text-navy-900">
            Recuperar contraseña
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Ingresa tu correo y te enviaremos un enlace seguro para crear una
            nueva contraseña.
          </p>
          <div className="mt-6">
            <ForgotPasswordForm />
          </div>
        </div>
      </div>
    </main>
  );
}
