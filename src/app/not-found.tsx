import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <Compass className="size-7" />
      </span>
      <div>
        <h1 className="text-xl font-semibold text-navy-900">Página no encontrada</h1>
        <p className="mt-1 text-sm text-slate-600">
          La página o el registro que buscas no existe o fue movido.
        </p>
      </div>
      <Link href="/dashboard" className="btn-primary">
        Volver al panel general
      </Link>
    </div>
  );
}
