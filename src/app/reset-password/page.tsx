import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import { isDevSqlite } from "@/lib/dev/mode";
import { getSupabaseEnv } from "@/lib/supabase/env";

import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function ResetPasswordPage() {
  if (isDevSqlite()) {
    redirect(
      `/login?message=${encodeURIComponent(
        "En modo local cambia tu contraseña desde Mi perfil.",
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
            Crea una nueva contraseña
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Elige una contraseña segura de al menos 8 caracteres. No podrás
            reutilizar el enlace.
          </p>
          <div className="mt-6">
            <ResetPasswordForm />
          </div>
        </div>
      </div>
    </main>
  );
}
