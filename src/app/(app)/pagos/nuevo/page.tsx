import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ArrowLeft, ArrowRight, CalendarClock, HandCoins, Search, Wallet } from "lucide-react";

import { InstallmentStatusBadge } from "@/components/ui/badges";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { PaymentForm } from "@/components/payments/payment-form";
import { requireUser } from "@/lib/auth";
import { getLoanDetail, listOpenLoanOptions } from "@/lib/data/loans";
import { listDueInstallments } from "@/lib/data/payments";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { todayISO } from "@/lib/finance/dates";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Registrar cobro" };

export default async function NewPaymentPage({ searchParams }: PageProps<"/pagos/nuevo">) {
  await requireUser();
  const [params, settings] = await Promise.all([
    searchParams,
    getSettings(),
  ]);

  const loanParam = typeof params.loan === "string" ? params.loan : "";
  const q = typeof params.q === "string" ? params.q : "";
  const error = typeof params.error === "string" ? params.error : null;
  const today = todayISO(settings.timezone);

  if (loanParam) {
    const detail = await getLoanDetail(loanParam);

    if (!detail) {
      return (
        <div className="mx-auto max-w-2xl space-y-5">
          <PageHeader title="Registrar cobro" />
          <Flash error="El préstamo no existe o no tienes acceso a él." />
          <Link href="/pagos/nuevo" className="btn-secondary btn-sm">
            <ArrowLeft className="size-4" /> Elegir otro préstamo
          </Link>
        </div>
      );
    }

    const { loan, installments } = detail;
    const payable = installments.filter(
      (item) => Number(item.balance) > 0 && item.effective_status !== "settled",
    );

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <Link href="/pagos/nuevo" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900">
            <ArrowLeft className="size-3.5" /> Elegir otro préstamo
          </Link>
          <PageHeader
            title="Registrar cobro"
            description={`${loan.loan_number} · ${loan.client_name} · ${loan.client_phone}`}
            actions={
              <Link href={`/prestamos/${loan.id}`} className="btn-secondary btn-sm">
                Ver préstamo <ArrowRight className="size-3.5" />
              </Link>
            }
          />
        </div>

        <Flash error={error} />

        <div className="card card-pad">
          <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Balance del préstamo</p>
              <p className="money mt-1">{money(loan.balance, settings)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cuota base</p>
              <p className="money mt-1">{money(loan.installment_amount, settings)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cuotas pagadas</p>
              <p className="mt-1 font-semibold text-navy-900">
                {loan.paid_installments}/{loan.installments_count}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Estado</p>
              <p className="mt-1 text-sm font-semibold text-navy-900">
                {loan.status === "active" ? "Activo" : loan.status}
              </p>
            </div>
          </div>
        </div>

        {loan.status !== "active" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Este préstamo no está activo y no admite pagos.
          </div>
        ) : payable.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            No hay cuotas pendientes de cobro en este préstamo.
          </div>
        ) : (
          <div className="card card-pad">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                <HandCoins className="size-4" />
              </span>
              <h2 className="section-title">Datos del pago</h2>
            </div>
            <div className="mt-4">
              <PaymentForm
                loanId={loan.id}
                installments={payable.map((item) => ({
                  id: item.id,
                  number: item.number,
                  due_date: item.due_date,
                  amount: Number(item.amount),
                  paid_amount: Number(item.paid_amount),
                  balance: Number(item.balance),
                  effective_status: item.effective_status,
                }))}
                currencySymbol={settings.currency_symbol}
                idempotencyKey={randomUUID()}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  const [loans, due] = await Promise.all([
    listOpenLoanOptions(q),
    listDueInstallments(today, 12),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Registrar cobro"
        description="Busca el préstamo del cliente o selecciona una cuota vencida para cobrar."
        actions={
          <Link href="/pagos" className="btn-secondary btn-sm">
            Ver historial
          </Link>
        }
      />

      <Flash error={error} />

      <div className="card card-pad">
        <form action="/pagos/nuevo" className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por cliente, préstamo o teléfono"
              className="field pl-9"
            />
          </div>
          <button type="submit" className="btn-primary btn-sm">
            <Search className="size-4" /> Buscar
          </button>
          {q ? (
            <Link href="/pagos/nuevo" className="btn-ghost btn-sm">
              Limpiar
            </Link>
          ) : null}
        </form>
      </div>

      {due.length > 0 ? (
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/70 px-5 py-3.5">
            <CalendarClock className="size-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-amber-900">
              Cuotas vencidas o de hoy ({due.length})
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Préstamo</th>
                  <th>Cuota</th>
                  <th>Vence</th>
                  <th className="text-right">Balance</th>
                  <th>Estado</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {due.map((installment) => (
                  <tr key={installment.id}>
                    <td className="font-medium text-navy-900">{installment.client_name}</td>
                    <td className="font-mono text-xs text-slate-600">{installment.loan_number}</td>
                    <td className="text-xs">#{installment.number}</td>
                    <td className="whitespace-nowrap text-xs">{formatDate(installment.due_date)}</td>
                    <td className="money text-right">{money(installment.balance, settings)}</td>
                    <td><InstallmentStatusBadge status={installment.effective_status} /></td>
                    <td className="text-right">
                      <Link href={`/pagos/nuevo?loan=${installment.loan_id}`} className="btn-primary btn-sm">
                        Cobrar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="section-title">Préstamos activos</h2>
          <span className="text-xs text-slate-500">{loans.length} resultado(s)</span>
        </div>
        {loans.length === 0 ? (
          <EmptyState
            icon={<Wallet className="size-5" />}
            title="No hay préstamos activos"
            description={q ? "Prueba con otra búsqueda." : "No hay préstamos disponibles para cobrar."}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Préstamo</th>
                  <th>Cliente</th>
                  <th className="text-right">Cuota</th>
                  <th className="text-right">Balance</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((loan) => (
                  <tr key={loan.id}>
                    <td className="font-mono text-xs font-semibold text-brand-700">{loan.loan_number}</td>
                    <td>
                      <Link href={`/clientes/${loan.client_id}`} className="font-medium text-navy-900 hover:text-brand-700">
                        {loan.client_name}
                      </Link>
                    </td>
                    <td className="money text-right">{money(loan.installment_amount, settings)}</td>
                    <td className="money text-right">{money(loan.balance, settings)}</td>
                    <td className="text-right">
                      <Link href={`/pagos/nuevo?loan=${loan.id}`} className="btn-primary btn-sm">
                        Cobrar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
