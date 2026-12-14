import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  HandCoins,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  UserRound,
  Wallet,
} from "lucide-react";

import { toggleClientStatusAction } from "@/app/actions/clients";
import { InstallmentStatusBadge, LoanStatusBadge, PaymentStatusBadge } from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getClientDetail } from "@/lib/data/clients";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Detalle de cliente" };

export default async function ClientDetailPage({ params, searchParams }: PageProps<"/clientes/[id]">) {
  const [user, { id }, search, settings] = await Promise.all([
    requireUser(),
    params,
    searchParams,
    getSettings(),
  ]);

  const detail = await getClientDetail(id);
  if (!detail) notFound();

  const { client, loans, installments, payments, totals } = detail;
  const isAdmin = user.role === "admin";
  const message = typeof search.message === "string" ? search.message : null;
  const error = typeof search.error === "string" ? search.error : null;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/clientes" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900">
          <ArrowLeft className="size-3.5" /> Volver a clientes
        </Link>
        <PageHeader
          title={client.full_name}
          description={`${client.code} · Cliente desde ${formatDate(client.created_at)}`}
          actions={
            <>
              {isAdmin ? (
                <>
                  <Link href={`/clientes/${client.id}/editar`} className="btn-secondary btn-sm">
                    <Pencil className="size-4" /> Editar
                  </Link>
                  <Link href={`/prestamos/nuevo?client=${client.id}`} className="btn-primary btn-sm">
                    <Plus className="size-4" /> Nuevo préstamo
                  </Link>
                </>
              ) : null}
              <Link href="/pagos/nuevo" className="btn-secondary btn-sm">
                <HandCoins className="size-4" /> Cobrar
              </Link>
            </>
          }
        />
      </div>

      <Flash message={message} error={error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Préstamos activos" value={String(totals.activeLoans)} icon={Wallet} tone="brand" />
        <KpiCard label="Deuda total" value={money(totals.totalDebt, settings)} icon={ReceiptText} tone="navy" />
        <KpiCard label="Pagado" value={money(totals.paid, settings)} icon={HandCoins} tone="green" />
        <KpiCard label="Balance pendiente" value={money(totals.balance, settings)} icon={CalendarDays} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.4fr]">
        <div className="card card-pad">
          <div className="flex items-start justify-between gap-3">
            <h2 className="section-title">Información del cliente</h2>
            <span className={client.status === "active" ? "badge-success" : "badge-neutral"}>
              {client.status === "active" ? "Activo" : "Inactivo"}
            </span>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Teléfono</dt>
                <dd className="font-medium text-navy-900">{client.phone}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Dirección</dt>
                <dd className="text-navy-900">{client.address ?? "No registrada"}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <UserRound className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Cobrador asignado</dt>
                <dd className="text-navy-900">{client.collector_name ?? "Sin asignar"}</dd>
              </div>
            </div>
            {client.notes ? (
              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <dt className="mb-1 text-xs font-semibold text-slate-500">Notas</dt>
                <dd className="whitespace-pre-line">{client.notes}</dd>
              </div>
            ) : null}
          </dl>

          {isAdmin ? (
            <form action={toggleClientStatusAction} className="mt-5 border-t border-slate-200 pt-4">
              <input type="hidden" name="id" value={client.id} />
              <input type="hidden" name="status" value={client.status === "active" ? "inactive" : "active"} />
              <button
                type="submit"
                className={client.status === "active" ? "btn-secondary btn-sm" : "btn-success btn-sm"}
              >
                {client.status === "active" ? "Desactivar cliente" : "Reactivar cliente"}
              </button>
              <p className="hint">
                {client.status === "active"
                  ? "No se podrán crear préstamos nuevos mientras esté inactivo."
                  : "El cliente podrá recibir préstamos nuevamente."}
              </p>
            </form>
          ) : null}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Historial de préstamos</h2>
            <span className="text-xs text-slate-500">{loans.length} préstamo(s)</span>
          </div>

          {loans.length === 0 ? (
            <EmptyState
              icon={<Wallet className="size-5" />}
              title="Sin préstamos registrados"
              description="Este cliente todavía no tiene préstamos."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Préstamo</th>
                    <th className="text-right">Capital</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Balance</th>
                    <th>Cuotas</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((loan) => (
                    <tr key={loan.id}>
                      <td>
                        <Link href={`/prestamos/${loan.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:text-brand-800">
                          {loan.loan_number}
                        </Link>
                        <p className="text-[11px] text-slate-400">{formatDate(loan.start_date)}</p>
                      </td>
                      <td className="money text-right">{money(loan.capital, settings)}</td>
                      <td className="money text-right">{money(loan.total_debt, settings)}</td>
                      <td className="money text-right">{money(loan.balance, settings)}</td>
                      <td className="whitespace-nowrap text-xs text-slate-600">
                        {loan.paid_installments}/{loan.installments_count}
                      </td>
                      <td>
                        <LoanStatusBadge status={loan.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Cuotas recientes</h2>
          </div>
          {installments.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-5" />} title="Sin cuotas" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cuota</th>
                    <th>Vence</th>
                    <th className="text-right">Monto</th>
                    <th className="text-right">Balance</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {installments.slice(0, 10).map((installment) => (
                    <tr key={installment.id}>
                      <td>
                        <Link href={`/prestamos/${installment.loan_id}`} className="text-xs font-medium text-brand-700">
                          {installment.loan_number} · #{installment.number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs">{formatDate(installment.due_date)}</td>
                      <td className="money text-right">{money(installment.amount, settings)}</td>
                      <td className="money text-right">{money(installment.balance, settings)}</td>
                      <td><InstallmentStatusBadge status={installment.effective_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Pagos recientes</h2>
          </div>
          {payments.length === 0 ? (
            <EmptyState icon={<ReceiptText className="size-5" />} title="Sin pagos registrados" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Recibo</th>
                    <th>Fecha</th>
                    <th className="text-right">Monto</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.slice(0, 10).map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <Link href={`/recibos/${payment.id}`} className="font-mono text-xs font-semibold text-brand-700">
                          {payment.payment_code}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs">{formatDateTime(payment.paid_at)}</td>
                      <td className="money text-right">{money(payment.amount, settings)}</td>
                      <td><PaymentStatusBadge status={payment.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
