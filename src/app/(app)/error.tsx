"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-red-50 text-red-600">
        <AlertTriangle className="size-7" />
      </span>
      <div>
        <h1 className="text-xl font-semibold text-navy-900">Ocurrió un error</h1>
        <p className="mt-1 text-sm text-slate-600">
          No pudimos completar esta operación. Puedes intentarlo de nuevo; si el
          problema continúa, revisa la conexión con la base de datos.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] text-slate-400">
            Referencia: {error.digest}
          </p>
        ) : null}
      </div>
      <button type="button" onClick={reset} className="btn-primary">
        <RotateCcw className="size-4" /> Intentar de nuevo
      </button>
    </div>
  );
}
