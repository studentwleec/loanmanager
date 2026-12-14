import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";

import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requireUser } from "@/lib/auth";
import { listRenewalEligibleLoans, listRenewals } from "@/lib/data/renewals";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Renovaciones" };

export default async function RenewalsPage({ searchParams }: PageProps<"/renovaciones">) {
  const [user, params, settings] = await Promise.all([
    requireUser(),
    searchParams,
    getSettings(),
  ]);

  const q = typeof params.q === "string" ? params.q : "";
  const page = Number(params.page ?? "1") || 1;
  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;
  const isAdmin = user.role === "admin";

  const [eligible, history] = await Promise.all([
    listRenewalEligibleLoans(),
    listRenewals({ search: q, page }),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Renovaciones"
        description={`Préstamos con al menos ${settings.renewal_min_paid_installments} cuotas pagadas listos para renovar.`}
      />

      <Flash message={message} error={error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Disponibles para renovar" value={String(eligible.length)} icon={RefreshCw} tone="green" />
        <KpiCard label="Renovaciones históricas" value={String(history.total)} icon={RefreshCw} tone="navy" />
        <KpiCard
          label="Capital renovado (página)"
          value={money(
            history.rows.reduce((sum, row) => sum + Number(row.new_capital), 0),
            settings,
          )}
          icon={RefreshCw}
          tone="brand"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="section-title">Préstamos elegibles</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            La renovación liquida el saldo pendiente y crea un préstamo nuevo vinculado.
          </p>
        </div>

        {eligible.length === 0 ? (
          <EmptyState
            icon={<RefreshCw className="size-5" />}
            title="No hay préstamos elegibles"
            description={`Los préstamos aparecen aquí al alcanzar ${settings.renewal_min_paid_installments} cuotas pagadas.`}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Préstamo</th>
                  <th>Cliente</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Pagado</th>
                  <th className="text-right">Saldo</th>
                  <th>Cuotas pagadas</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {eligible.map((loan) => (
                  <tr key={loan.id}>
                    <td>
                      <Link href={`/prestamos/${loan.id}`} className="font-mono text-xs font-semibold text-brand-700">
                        {loan.loan_number}
                      </Link>
                    </td>
                    <td>
                      <Link href={`/clientes/${loan.client_id}`} className="font-medium text-navy-900 hover:text-brand-700">
                        {loan.client_name}
                      </Link>
                      <p className="text-[11px] text-slate-400">{loan.collector_name ?? "Sin cobrador"}</p>
                    </td>
                    <td className="money text-right">{money(loan.capital, settings)}</td>
                    <td className="money text-right text-emerald-700">{money(loan.paid_amount, settings)}</td>
                    <td className="money text-right">{money(loan.balance, settings)}</td>
                    <td className="text-xs font-semibold text-navy-800">{loan.paid_installments}</td>
                    <td className="text-right">
                      {isAdmin ? (
                        <Link href={`/prestamos/${loan.id}/renovar`} className="btn-primary btn-sm">
                          Renovar <ArrowRight className="size-3.5" />
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">Solo administrador</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="section-title">Historial de renovaciones</h2>
            <p className="mt-0.5 text-xs text-slate-500">Renovaciones confirmadas y sus montos.</p>
          </div>
          <form action="/renovaciones" className="flex items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar cliente o préstamo"
              className="field w-56 py-2 text-xs"
            />
            <button type="submit" className="btn-secondary btn-sm">Buscar</button>
          </form>
        </div>

        {history.rows.length === 0 ? (
          <EmptyState icon={<RefreshCw className="size-5" />} title="Sin renovaciones registradas" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Préstamo anterior</th>
                  <th>Préstamo nuevo</th>
                  <th className="text-right">Saldo absorbido</th>
                  <th className="text-right">Nuevo capital</th>
                  <th className="text-right">Desembolso</th>
                  <th>Registró</th>
                </tr>
              </thead>
              <tbody>
                {history.rows.map((renewal) => (
                  <tr key={renewal.id}>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(renewal.created_at)}</td>
                    <td className="font-medium text-navy-900">{renewal.client_name}</td>
                    <td>
                      <Link href={`/prestamos/${renewal.original_loan_id}`} className="font-mono text-xs text-slate-600 hover:text-brand-700">
                        {renewal.original_loan_number}
                      </Link>
                    </td>
                    <td>
                      <Link href={`/prestamos/${renewal.new_loan_id}`} className="font-mono text-xs font-semibold text-brand-700">
                        {renewal.new_loan_number}
                      </Link>
                    </td>
                    <td className="money text-right">{money(renewal.previous_balance, settings)}</td>
                    <td className="money text-right">{money(renewal.new_capital, settings)}</td>
                    <td className="money text-right">{money(renewal.new_disbursement, settings)}</td>
                    <td className="text-xs text-slate-600">{renewal.created_by_name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={history.page}
          pageCount={history.pageCount}
          basePath="/renovaciones"
          params={{ q }}
        />
      </div>
    </div>
  );
}
