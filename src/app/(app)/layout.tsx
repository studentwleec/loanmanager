import Link from "next/link";
import { CalendarDays, HandCoins } from "lucide-react";

import { Sidebar } from "@/components/shell/sidebar";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data/settings";

// Todas las páginas autenticadas dependen de la sesión y de datos en vivo.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([requireUser(), getSettings()]);

  const today = new Intl.DateTimeFormat(settings.locale || "es-DO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: settings.timezone || "America/Santo_Domingo",
  }).format(new Date());

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <Sidebar
        user={{ full_name: user.full_name, email: user.email, role: user.role }}
        businessName={settings.business_name}
      />

      <div className="flex min-w-0 flex-col">
        <header className="no-print hidden items-center justify-between gap-4 border-b border-slate-200 bg-white/70 px-6 py-3.5 backdrop-blur lg:flex xl:px-8">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <CalendarDays className="size-4 text-slate-400" />
            <span className="capitalize">{today}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/pagos/nuevo" className="btn-primary btn-sm">
              <HandCoins className="size-4" /> Registrar cobro
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <footer className="no-print border-t border-slate-200 px-4 py-4 text-center text-[11px] text-slate-400 sm:px-6 lg:px-8">
          {settings.business_name} · LoanManager Pro · {settings.currency_code} ·
          Zona horaria {settings.timezone}
        </footer>
      </div>
    </div>
  );
}
