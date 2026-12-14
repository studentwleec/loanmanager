import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Download,
  FileText,
  Printer,
  ReceiptText,
  Share2,
} from "lucide-react";

import { voidPaymentAction } from "@/app/actions/payments";
import { ConfirmButton, CopyButton, PrintButton, WhatsAppShare } from "@/components/ui/actions";
import { PaymentStatusBadge } from "@/components/ui/badges";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getPayment } from "@/lib/data/payments";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Recibo de pago" };

export default async function ReceiptPage({ params, searchParams }: PageProps<"/recibos/[id]">) {
  const [user, { id }, search, settings] = await Promise.all([
    requireUser(),
    params,
    searchParams,
    getSettings(),
  ]);

  const payment = await getPayment(id);
  if (!payment) notFound();

  const message = typeof search.message === "string" ? search.message : null;
  const error = typeof search.error === "string" ? search.error : null;
  const isAdmin = user.role === "admin";
  const canVoid =
    isAdmin && payment.status === "active" && payment.loan_status !== "settled";

  const shareText = [
    `Hola ${payment.client_name},`,
    `recibimos tu pago ${payment.payment_code} por ${money(payment.amount, settings)}`,
    `del préstamo ${payment.loan_number} (cuota #${payment.installment_number}).`,
    `Balance pendiente: ${money(payment.balance_after, settings)}.`,
    `Gracias por tu pago. — ${settings.business_name}`,
  ].join(" ");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="no-print">
        <Link href="/pagos" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900">
          <ArrowLeft className="size-3.5" /> Volver a pagos
        </Link>
        <PageHeader
          title="Recibo de pago"
          description={`${payment.payment_code} · ${payment.client_name}`}
          actions={
            <>
              <a href={`/api/recibos/${payment.id}/pdf`} className="btn-secondary btn-sm" target="_blank" rel="noreferrer">
                <Download className="size-4" /> PDF
              </a>
              <PrintButton />
              <WhatsAppShare phone={payment.client_phone} text={shareText} />
            </>
          }
        />
      </div>

      <div className="no-print">
        <Flash message={message} error={error} />
      </div>

      <article className="print-page card overflow-hidden">
        <div className="border-b-2 border-brand-600 px-6 py-5 sm:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {settings.logo_url && !settings.logo_url.toLowerCase().endsWith(".svg") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={settings.logo_url}
                  alt={settings.business_name}
                  className="h-14 w-14 rounded-xl object-contain"
                />
              ) : (
                <span className="grid size-12 place-items-center rounded-xl bg-brand-600 text-white">
                  <ReceiptText className="size-6" />
                </span>
              )}
              <div>
                <p className="text-lg font-semibold text-navy-900">{settings.business_name}</p>
                {settings.legal_name ? (
                  <p className="text-xs text-slate-500">{settings.legal_name}</p>
                ) : null}
                {settings.business_phone ? (
                  <p className="text-xs text-slate-500">{settings.business_phone}</p>
                ) : null}
                {settings.business_address ? (
                  <p className="text-xs text-slate-500">{settings.business_address}</p>
                ) : null}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-400 uppercase">
                Recibo de pago
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-brand-700">
                {payment.payment_code}
              </p>
              <div className="mt-2 flex justify-end">
                <PaymentStatusBadge status={payment.status} />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-6 sm:px-8">
          {payment.status === "voided" ? (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="flex items-center gap-2 font-semibold">
                <Ban className="size-4" /> Pago anulado
              </p>
              <p className="mt-1 text-xs">
                Motivo: {payment.void_reason} · {formatDateTime(payment.voided_at)}
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="kpi-label">Cliente</p>
              <p className="mt-1 font-semibold text-navy-900">{payment.client_name}</p>
              <p className="text-xs text-slate-500">
                {payment.client_code} · {payment.client_phone}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="kpi-label">Préstamo</p>
              <p className="mt-1 font-semibold text-navy-900">{payment.loan_number}</p>
              <p className="text-xs text-slate-500">
                Cuota #{payment.installment_number} · vence {formatDate(payment.due_date)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 px-5 py-4">
            <div>
              <p className="kpi-label">Monto recibido</p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-navy-900">
                {money(payment.amount, settings)}
              </p>
            </div>
            <div className="text-right">
              <p className="kpi-label">Balance pendiente</p>
              <p className="mt-1 font-mono text-lg font-semibold text-navy-800">
                {money(payment.balance_after, settings)}
              </p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-slate-100 text-sm">
            <DetailRow label="Fecha del pago" value={formatDateTime(payment.paid_at)} />
            <DetailRow label="Método de pago" value={PAYMENT_METHOD_LABEL[payment.method] ?? payment.method} />
            <DetailRow label="Cobrador" value={payment.collector_name ?? "—"} />
            <DetailRow label="Capital recuperado" value={money(payment.principal_portion, settings)} />
            <DetailRow label="Ganancia reconocida" value={money(payment.profit_portion, settings)} />
            <DetailRow label="Monto total del préstamo" value={money(payment.loan_total_debt, settings)} />
            {payment.notes ? <DetailRow label="Notas" value={payment.notes} /> : null}
          </dl>

          <div className="mt-6 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
            <p>{settings.receipt_footer}</p>
            <p className="mt-1">
              {settings.business_name} · Documento generado por LoanManager Pro
            </p>
          </div>
        </div>
      </article>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={payment.payment_code} label="Copiar código" />
          <Link href={`/prestamos/${payment.loan_id}`} className="btn-secondary btn-sm">
            <FileText className="size-4" /> Ver préstamo
          </Link>
          <Link href={`/clientes/${payment.client_id}`} className="btn-secondary btn-sm">
            Ver cliente
          </Link>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Share2 className="size-3.5" /> Comparte el recibo por WhatsApp o descárgalo en PDF.
        </div>
      </div>

      {canVoid ? (
        <div className="no-print card card-pad border-red-200">
          <h2 className="text-sm font-semibold text-red-800">Anular este pago</h2>
          <p className="mt-1 text-xs text-slate-600">
            La anulación revierte el abono de la cuota, ajusta el balance y deja
            un movimiento de reverso en la caja. Queda registrada en auditoría y
            no elimina el pago.
          </p>
          <form action={voidPaymentAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="payment_id" value={payment.id} />
            <div className="min-w-0 flex-1">
              <label htmlFor="reason" className="label">
                Motivo de la anulación <span className="text-red-500">*</span>
              </label>
              <input
                id="reason"
                name="reason"
                required
                minLength={5}
                maxLength={300}
                className="field"
                placeholder="Ej. Pago registrado por error de captura"
              />
            </div>
            <ConfirmButton
              message="¿Confirmas la anulación de este pago? Esta acción no se puede deshacer."
            >
              <Ban className="size-4" /> Anular pago
            </ConfirmButton>
          </form>
        </div>
      ) : isAdmin && payment.status === "active" && payment.loan_status === "settled" ? (
        <div className="no-print rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No se puede anular un pago de un préstamo ya renovado.
        </div>
      ) : null}

      <p className="no-print text-center text-[11px] text-slate-400">
        <Printer className="mr-1 inline size-3" /> Usa el botón Imprimir para
        generar una copia física.
      </p>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-navy-900">{value}</dd>
    </div>
  );
}
