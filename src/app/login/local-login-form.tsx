import { LogIn } from "lucide-react";

import { devLoginAction } from "@/app/actions/dev-auth";
import { defaultAdminCredentials } from "@/lib/dev/db";

export function LocalLoginForm({
  next,
  error,
}: {
  next: string;
  error?: string | null;
}) {
  const credentials = defaultAdminCredentials();

  return (
    <form action={devLoginAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-3.5 py-3 text-xs leading-relaxed text-brand-900">
        <p className="font-semibold">Modo local con SQLite</p>
        <p className="mt-0.5 text-brand-800">
          Cuenta inicial: <strong>{credentials.email}</strong> · contraseña{" "}
          <strong>{credentials.password}</strong>
        </p>
        <p className="mt-1 text-brand-700/80">
          Los datos se guardan en <code>.data/loanmanager.db</code>. Cambia la
          contraseña desde Mi perfil.
        </p>
      </div>

      <div>
        <label htmlFor="email" className="label">
          Correo electrónico
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={credentials.email}
          className="field"
          placeholder="admin@loanmanager.local"
        />
      </div>

      <div>
        <label htmlFor="password" className="label">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          defaultValue={credentials.password}
          className="field"
          placeholder="••••••••"
        />
      </div>

      <button type="submit" className="btn-primary w-full">
        <LogIn className="size-4" /> Iniciar sesión
      </button>
    </form>
  );
}
