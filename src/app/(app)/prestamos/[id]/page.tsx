import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CircleDollarSign,
  HandCoins,
  History,
  RefreshCw,
  ReceiptText,
  Wallet,
} from "lucide-react";

import { InstallmentStatusBadge, LoanStatusBadge, PaymentStatusBadge } from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { PaymentForm } from "@/components/payments/payment-form";
import { requireUser } from "@/lib/auth";
import { getLoanDetail } from "@/lib/data/loans";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { FREQUENCY_LABEL } from "@/lib/finance/loan";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Detalle del préstamo" };

export default async function LoanDetailPage({ params, searchParams }: PageProps<"/prestamos/[id]">) {
  const [user, { id }, search, settings] = await Promise.all([
    requireUser(),
    params,
    searchParams,
    getSettings(),
  ]);

  const detail = await getLoanDetail(id);
  if (!detail) notFound();

  const { loan, installments, payments, renewal, parentLoanNumber } = detail;
  const isAdmin = user.role === "admin";
  const canPay =
    loan.status === "active" && (isAdmin || loan.collector_id === user.id);
  const canRenew =
    isAdmin &&
    loan.status === "active" &&
    !loan.is_renewed &&
    loan.balance > 0 &&
    loan.paid_installments >= settings.renewal_min_paid_installments;

  const progress = loan.total_debt > 0 ? Math.min(loan.paid_amount / loan.total_debt, 1) : 0;
  const message = typeof search.message === "string" ? search.message : null;
  const error = typeof search.error === "string" ? search.error : null;
  const payable = installments.filter((item) => item.balance > 0 && item.effective_status !== "settled");

  return (
    <div className="space-y-5">
      <div>
        <Link href="/prestamos" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900">
          <ArrowLeft className="size-3.5" /> Volver a préstamos
        </Link>
        <PageHeader
          title={loan.loan_number}
          description={`${loan.client_name} · ${loan.client_code} · ${FREQUENCY_LABEL[loan.frequency]}`}
          actions={
            <>
              {canRenew ? (
                <Link href={`/prestamos/${loan.id}/renovar`} className="btn-secondary btn-sm">
                  <RefreshCw className="size-4" /> Renovar
                </Link>
              ) : null}
              {canPay ? (
                <a href="#cobrar" className="btn-primary btn-sm">
                  <HandCoins className="size-4" /> Registrar pago
                </a>
              ) : null}
            </>
          }
        />
      </div>

      <Flash message={message} error={error} />

      {loan.status === "settled" && renewal ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy-200 bg-navy-50 px-4 py-3 text-sm text-navy-800">
          <span className="flex items-center gap-2">
            <RefreshCw className="size-4" />
            Este préstamo fue renovado el {formatDateTime(renewal.created_at)}. Saldo absorbido:{" "}
            <strong>{money(renewal.previous_balance, settings)}</strong>.
          </span>
          <Link href={`/prestamos/${renewal.new_loan_id}`} className="inline-flex items-center gap-1 font-semibold text-brand-700">
            Ver nuevo préstamo <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      {parentLoanNumber ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          Renovación del préstamo{" "}
          <Link href={`/prestamos/${loan.parent_loan_id}`} className="font-semibold text-brand-700">
            {parentLoanNumber}
          </Link>
          .
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Capital" value={money(loan.capital, settings)} icon={Wallet} tone="navy" />
        <KpiCard label="Deuda total" value={money(loan.total_debt, settings)} icon={ReceiptText} tone="brand" />
        <KpiCard label="Pagado" value={money(loan.paid_amount, settings)} icon={HandCoins} tone="green" />
        <KpiCard label="Balance" value={money(loan.balance, settings)} icon={CircleDollarSign} tone={loan.balance > 0 ? "amber" : "green"} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.6fr]">
        <div className="card card-pad">
          <div className="flex items-start justify-between gap-3">
            <h2 className="section-title">Condiciones del préstamo</h2>
            <LoanStatusBadge status={loan.status} />
          </div>

          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Cliente" value={loan.client_name} />
            <Row label="Teléfono" value={loan.client_phone} />
            <Row label="Cobrador" value={loan.collector_name ?? "Sin asignar"} />
            <Row label="Contrato descontado" value={money(loan.contract_amount, settings)} />
            <Row label="Ganancia" value={money(loan.profit_amount, settings)} />
            <Row label="Monto entregado" value={money(loan.disbursed_amount, settings)} />
            <Row label="Cuota base" value={money(loan.installment_amount, settings)} />
            <Row label="Cuotas" value={`${loan.installments_count} · ${FREQUENCY_LABEL[loan.frequency]}`} />
            <Row label="Entrega" value={formatDate(loan.start_date)} />
            <Row label="Primer vencimiento" value={formatDate(loan.first_due_date)} />
            <Row
              label="Próximo pago"
              value={loan.next_due_date ? formatDate(loan.next_due_date) : "—"}
            />
          </dl>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Progreso de pago</span>
              <span className="font-semibold text-navy-800">{Math.round(progress * 100)}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {loan.paid_installments} de {loan.installments_count} cuotas pagadas
              {loan.overdue_installments > 0 ? (
                <span className="font-medium text-red-600"> · {loan.overdue_installments} atrasada(s)</span>
              ) : null}
            </p>
          </div>

          {loan.notes ? (
            <div className="mt-5 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              <p className="mb-1 text-xs font-semibold text-slate-500">Notas</p>
              <p className="whitespace-pre-line">{loan.notes}</p>
            </div>
          ) : null}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">Plan de cuotas</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {loan.paid_installments} pagadas · {loan.pending_installments} pendientes
              </p>
            </div>
          </div>
          <div className="table-wrap max-h-[560px] overflow-y-auto">
            <table className="data-table">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>#</th>
                  <th>Vence</th>
                  <th className="text-right">Monto</th>
                  <th className="text-right">Pagado</th>
                  <th className="text-right">Balance</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {installments.map((installment) => (
                  <tr key={installment.id}>
                    <td className="text-xs font-semibold text-slate-500">{installment.number}</td>
                    <td className="whitespace-nowrap text-xs">{formatDate(installment.due_date)}</td>
                    <td className="money text-right">{money(installment.amount, settings)}</td>
                    <td className="money text-right text-emerald-700">{money(installment.paid_amount, settings)}</td>
                    <td className="money text-right">{money(installment.balance, settings)}</td>
                    <td><InstallmentStatusBadge status={installment.effective_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {canPay ? (
        <div id="cobrar" className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.6fr]">
          <div className="card card-pad">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                <HandCoins className="size-4" />
              </span>
              <h2 className="section-title">Registrar cobro</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Selecciona la cuota, confirma el monto y genera el recibo.
            </p>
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

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="section-title">Historial de pagos</h2>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <History className="size-3.5" /> {payments.length}
              </span>
            </div>
            {payments.length === 0 ? (
              <EmptyState icon={<ReceiptText className="size-5" />} title="Sin pagos registrados" />
            ) : (
              <div className="table-wrap max-h-[520px] overflow-y-auto">
                <table className="data-table">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th>Recibo</th>
                      <th>Fecha</th>
                      <th>Cuota</th>
                      <th className="text-right">Monto</th>
                      <th className="text-right">Capital</th>
                      <th className="text-right">Ganancia</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <Link href={`/recibos/${payment.id}`} className="font-mono text-xs font-semibold text-brand-700">
                            {payment.payment_code}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap text-xs">{formatDateTime(payment.paid_at)}</td>
                        <td className="text-xs">#{payment.installment_number}</td>
                        <td className="money text-right">{money(payment.amount, settings)}</td>
                        <td className="money text-right text-slate-600">{money(payment.principal_portion, settings)}</td>
                        <td className="money text-right text-emerald-700">{money(payment.profit_portion, settings)}</td>
                        <td><PaymentStatusBadge status={payment.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Historial de pagos</h2>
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
                    <th>Cuota</th>
                    <th className="text-right">Monto</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <Link href={`/recibos/${payment.id}`} className="font-mono text-xs font-semibold text-brand-700">
                          {payment.payment_code}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs">{formatDateTime(payment.paid_at)}</td>
                      <td className="text-xs">#{payment.installment_number}</td>
                      <td className="money text-right">{money(payment.amount, settings)}</td>
                      <td><PaymentStatusBadge status={payment.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {renewal ? (
        <div className="card card-pad">
          <div className="flex items-center gap-2">
            <CalendarClock className="size-4 text-navy-600" />
            <h2 className="section-title">Datos de la renovación</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Saldo anterior</p>
              <p className="money mt-1">{money(renewal.previous_balance, settings)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Nuevo capital</p>
              <p className="money mt-1">{money(renewal.new_capital, settings)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Nuevo contrato</p>
              <p className="money mt-1">{money(renewal.new_contract, settings)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Desembolso al cliente</p>
              <p className="money mt-1">{money(renewal.new_disbursement, settings)}</p>
            </div>
          </div>
          {renewal.notes ? <p className="mt-3 text-sm text-slate-600">{renewal.notes}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-navy-900">{value}</dd>
    </div>
  );
}
