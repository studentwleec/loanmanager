import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

import { RenewalForm } from "./renewal-form";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { getRenewalCandidate } from "@/lib/data/loans";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { addDaysISO, todayISO } from "@/lib/finance/dates";

export const metadata: Metadata = { title: "Renovar préstamo" };

export default async function RenewLoanPage({ params, searchParams }: PageProps<"/prestamos/[id]/renovar">) {
  await requireAdmin();
  const [{ id }, search, settings] = await Promise.all([params, searchParams, getSettings()]);
  const candidate = await getRenewalCandidate(id);
  if (!candidate) notFound();

  const { loan, alreadyRenewed } = candidate;
  const error = typeof search.error === "string" ? search.error : null;
  const minimum = settings.renewal_min_paid_installments;

  const blockedReason = alreadyRenewed
    ? "Este préstamo ya fue renovado."
    : loan.status !== "active"
      ? "Solo se pueden renovar préstamos activos."
      : loan.balance <= 0
        ? "El préstamo no tiene saldo pendiente."
        : loan.paid_installments < minimum
          ? `La renovación requiere al menos ${minimum} cuotas pagadas. Este préstamo tiene ${loan.paid_installments}.`
          : null;

  const today = todayISO(settings.timezone);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <Link href={`/prestamos/${id}`} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900">
          <ArrowLeft className="size-3.5" /> Volver al préstamo
        </Link>
        <PageHeader
          title="Renovar préstamo"
          description={`${loan.loan_number} · ${loan.client_name} · ${loan.paid_installments}/${loan.installments_count} cuotas pagadas`}
        />
      </div>

      <Flash error={error} />

      {blockedReason ? (
        <div className="card card-pad">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Renovación no disponible</p>
              <p className="mt-1">{blockedReason}</p>
              <Link href={`/prestamos/${id}`} className="mt-3 inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                <RefreshCw className="size-3.5" /> Volver al detalle
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="card card-pad">
            <h2 className="section-title">Resumen del préstamo original</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Capital original</p>
                <p className="money mt-1">{money(loan.capital, settings)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cuotas pagadas</p>
                <p className="mt-1 font-semibold text-navy-900">
                  {loan.paid_installments}/{loan.installments_count}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Saldo pendiente</p>
                <p className="money mt-1 text-amber-700">{money(loan.balance, settings)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cobrador</p>
                <p className="mt-1 text-sm font-medium text-navy-900">
                  {loan.collector_name ?? "Sin asignar"}
                </p>
              </div>
            </div>
          </div>

          <RenewalForm
            loanId={loan.id}
            previousCapital={Number(loan.capital)}
            previousBalance={Number(loan.balance)}
            contractRate={settings.contract_rate}
            profitRate={settings.profit_rate}
            installments={settings.default_installments}
            defaultFirstDue={addDaysISO(today, 7)}
            currencySymbol={settings.currency_symbol}
          />
        </>
      )}
    </div>
  );
}
