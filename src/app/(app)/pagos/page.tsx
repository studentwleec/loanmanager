import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins, Plus, ReceiptText } from "lucide-react";

import { PaymentStatusBadge } from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requireUser } from "@/lib/auth";
import { listPayments } from "@/lib/data/payments";
import { listActiveCollectors, getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Pagos y cobros" };

export default async function PaymentsPage({ searchParams }: PageProps<"/pagos">) {
  const [user, params, settings, collectors] = await Promise.all([
    requireUser(),
    searchParams,
    getSettings(),
    listActiveCollectors(),
  ]);

  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "active";
  const collector = typeof params.collector === "string" ? params.collector : "";
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const page = Number(params.page ?? "1") || 1;

  const result = await listPayments({
    search: q,
    status,
    collectorId: collector || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
  });

  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;
  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pagos y cobros"
        description="Historial de pagos, recibos generados y anulaciones auditadas."
        actions={
          <Link href="/pagos/nuevo" className="btn-primary btn-sm">
            <Plus className="size-4" /> Registrar cobro
          </Link>
        }
      />

      <Flash message={message} error={error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total cobrado (página)" value={money(result.totals.amount, settings)} icon={HandCoins} tone="green" />
        <KpiCard label="Capital recuperado" value={money(result.totals.capital, settings)} icon={ReceiptText} tone="navy" />
        <KpiCard label="Ganancia reconocida" value={money(result.totals.profit, settings)} icon={ReceiptText} tone="brand" />
      </div>

      <div className="card">
        <form action="/pagos" className="flex flex-wrap items-end gap-2 border-b border-slate-100 px-4 py-3.5">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por recibo, cliente o préstamo"
              className="field"
              aria-label="Buscar pagos"
            />
          </div>
          <select name="status" defaultValue={status} className="field w-auto py-2 text-xs">
            <option value="active">Válidos</option>
            <option value="voided">Anulados</option>
            <option value="all">Todos</option>
          </select>
          {isAdmin ? (
            <select name="collector" defaultValue={collector} className="field w-auto py-2 text-xs">
              <option value="">Todos los cobradores</option>
              {collectors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          ) : null}
          <label className="text-xs text-slate-500">
            Desde
            <input type="date" name="from" defaultValue={from} className="field mt-1 w-auto py-2 text-xs" />
          </label>
          <label className="text-xs text-slate-500">
            Hasta
            <input type="date" name="to" defaultValue={to} className="field mt-1 w-auto py-2 text-xs" />
          </label>
          <button type="submit" className="btn-secondary btn-sm">Filtrar</button>
          <p className="ml-auto text-xs text-slate-500">{result.total} pago(s)</p>
        </form>

        {result.rows.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="size-5" />}
            title="No hay pagos registrados"
            description="Los cobros aparecerán aquí con su recibo y desglose contable."
            action={
              <Link href="/pagos/nuevo" className="btn-primary btn-sm">
                <Plus className="size-4" /> Registrar cobro
              </Link>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Recibo</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Préstamo / cuota</th>
                  <th className="text-right">Monto</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Ganancia</th>
                  <th>Método</th>
                  <th>Cobrador</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <Link href={`/recibos/${payment.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:text-brand-800">
                        {payment.payment_code}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(payment.paid_at)}</td>
                    <td>
                      <Link href={`/clientes/${payment.client_id}`} className="font-medium text-navy-900 hover:text-brand-700">
                        {payment.client_name}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-600">
                      {payment.loan_number} · #{payment.installment_number}
                    </td>
                    <td className="money text-right">{money(payment.amount, settings)}</td>
                    <td className="money text-right text-slate-600">{money(payment.principal_portion, settings)}</td>
                    <td className="money text-right text-emerald-700">{money(payment.profit_portion, settings)}</td>
                    <td className="text-xs text-slate-600">{PAYMENT_METHOD_LABEL[payment.method] ?? payment.method}</td>
                    <td className="text-xs text-slate-600">{payment.collector_name ?? "—"}</td>
                    <td><PaymentStatusBadge status={payment.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          basePath="/pagos"
          params={{
            q,
            status: status === "active" ? undefined : status,
            collector,
            from,
            to,
          }}
        />
      </div>
    </div>
  );
}
