import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  HandCoins,
  PiggyBank,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { getReportsData } from "@/lib/data/reports";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatDate, formatPeriod } from "@/lib/utils";

export const metadata: Metadata = { title: "Reportes" };

const GROUP_LABEL: Record<string, string> = {
  day: "Diario",
  week: "Semanal",
  month: "Mensual",
};

export default async function ReportsPage({ searchParams }: PageProps<"/reportes">) {
  await requireAdmin();
  const [settings, params] = await Promise.all([getSettings(), searchParams]);

  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const groupParam = typeof params.group === "string" ? params.group : "day";
  const error = typeof params.error === "string" ? params.error : null;

  const data = await getReportsData({ from, to, group: groupParam });
  const query = new URLSearchParams({
    from: data.from,
    to: data.to,
    group: data.group,
  }).toString();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reportes"
        description="Resultados del período, cobros, capital recuperado, gastos y desempeño por cobrador."
        actions={
          <>
            <a href={`/api/reportes/xlsx?${query}`} className="btn-secondary btn-sm">
              <FileSpreadsheet className="size-4" /> Excel
            </a>
            <a href={`/api/reportes/pdf?${query}`} className="btn-primary btn-sm" target="_blank" rel="noreferrer">
              <FileText className="size-4" /> PDF
            </a>
          </>
        }
      />

      <Flash error={error} />

      <form action="/reportes" className="card card-pad flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="from" className="label">
            Desde
          </label>
          <input id="from" type="date" name="from" defaultValue={data.from} className="field w-auto py-2 text-xs" />
        </div>
        <div>
          <label htmlFor="to" className="label">
            Hasta
          </label>
          <input id="to" type="date" name="to" defaultValue={data.to} className="field w-auto py-2 text-xs" />
        </div>
        <div>
          <label htmlFor="group" className="label">
            Agrupar cobros
          </label>
          <select id="group" name="group" defaultValue={data.group} className="field w-auto py-2 text-xs">
            <option value="day">Diario</option>
            <option value="week">Semanal</option>
            <option value="month">Mensual</option>
          </select>
        </div>
        <button type="submit" className="btn-primary btn-sm">
          <BarChart3 className="size-4" /> Generar reporte
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <Download className="size-3.5" /> Exporta el mismo período en Excel o PDF
        </div>
      </form>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Cobrado en el período"
          value={money(data.totals.collected, settings)}
          hint={`${data.totals.payments} pago(s) registrados`}
          icon={HandCoins}
          tone="green"
        />
        <KpiCard
          label="Capital recuperado"
          value={money(data.totals.capital, settings)}
          hint="Porción de capital de los cobros"
          icon={PiggyBank}
          tone="navy"
        />
        <KpiCard
          label="Ganancia del período"
          value={money(data.totals.profit, settings)}
          hint="Reconocida al cobrar cuotas"
          icon={TrendingUp}
          tone="brand"
        />
        <KpiCard
          label="Gastos"
          value={money(data.totals.expenses, settings)}
          hint="Gastos válidos del período"
          icon={TrendingDown}
          tone={data.totals.expenses > 0 ? "red" : "slate"}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">Resultados y cartera</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatDate(data.from)} — {formatDate(data.to)} · Agrupación {GROUP_LABEL[data.group]}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-3">
            <Cell label="Préstamos activos" value={String(data.loans.active)} />
            <Cell label="Préstamos pagados" value={String(data.loans.paid)} />
            <Cell label="Préstamos renovados" value={String(data.loans.settled)} />
            <Cell label="Capital activo" value={money(data.loans.capitalActive, settings)} />
            <Cell label="Balance por cobrar" value={money(data.loans.pendingBalance, settings)} />
            <Cell label="Renovaciones" value={String(data.renewalsCount)} />
            <Cell label="Contrato (período)" value={money(data.pnl.contract_income, settings)} />
            <Cell label="Otros ingresos" value={money(data.pnl.other_income, settings)} />
            <Cell label="Caja neta" value={money(data.pnl.net_cash, settings)} />
            <Cell label="Desembolsos" value={money(data.pnl.disbursements, settings)} />
            <Cell label="Aportes de capital" value={money(data.pnl.capital_injections, settings)} />
            <Cell label="Resultado neto" value={money(data.pnl.net_income, settings)} />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Cobros por {GROUP_LABEL[data.group].toLowerCase()}</h2>
            <p className="mt-0.5 text-xs text-slate-500">Solo pagos válidos (excluye anulados).</p>
          </div>
          {data.payments.length === 0 ? (
            <EmptyState icon={<BarChart3 className="size-5" />} title="Sin cobros en el período" />
          ) : (
            <div className="table-wrap max-h-[320px] overflow-y-auto">
              <table className="data-table">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>Período</th>
                    <th className="text-right">Pagos</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Capital</th>
                    <th className="text-right">Ganancia</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((row) => (
                    <tr key={row.period}>
                      <td className="whitespace-nowrap text-xs font-medium text-navy-800">
                        {formatPeriod(row.period, data.group)}
                      </td>
                      <td className="text-right text-xs">{row.payments_count}</td>
                      <td className="money text-right">{money(row.total, settings)}</td>
                      <td className="money text-right text-slate-600">{money(row.capital, settings)}</td>
                      <td className="money text-right text-emerald-700">{money(row.profit, settings)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="section-title">Desempeño por cobrador</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Cobros del período, ganancia reconocida y cartera asignada.
          </p>
        </div>
        {data.collectors.length === 0 ? (
          <EmptyState icon={<Wallet className="size-5" />} title="Sin cobradores con actividad" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cobrador</th>
                  <th className="text-right">Cobros</th>
                  <th className="text-right">Cobrado</th>
                  <th className="text-right">Ganancia</th>
                  <th className="text-right">Préstamos activos</th>
                  <th className="text-right">Balance pendiente</th>
                </tr>
              </thead>
              <tbody>
                {data.collectors.map((row) => (
                  <tr key={row.collector_id}>
                    <td className="font-medium text-navy-900">{row.collector_name}</td>
                    <td className="text-right text-xs">{row.payments_count}</td>
                    <td className="money text-right">{money(row.collected, settings)}</td>
                    <td className="money text-right text-emerald-700">{money(row.profit, settings)}</td>
                    <td className="text-right text-xs">{row.active_loans}</td>
                    <td className="money text-right">{money(row.pending_balance, settings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="section-title">Gastos del período</h2>
            <p className="mt-0.5 text-xs text-slate-500">Incluye gastos anulados para trazabilidad.</p>
          </div>
          <span className="text-xs text-slate-500">{data.expenses.length} gasto(s)</span>
        </div>
        {data.expenses.length === 0 ? (
          <EmptyState icon={<RefreshCw className="size-5" />} title="Sin gastos registrados" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Descripción</th>
                  <th>Método</th>
                  <th>Registró</th>
                  <th className="text-right">Monto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.expenses.map((expense) => (
                  <tr key={expense.id} className={expense.is_voided ? "opacity-60" : undefined}>
                    <td className="whitespace-nowrap text-xs">{formatDate(expense.expense_date)}</td>
                    <td className="text-xs">{expense.category}</td>
                    <td className="max-w-[260px] truncate text-xs text-slate-600">{expense.description}</td>
                    <td className="text-xs">{PAYMENT_METHOD_LABEL[expense.method] ?? expense.method}</td>
                    <td className="text-xs text-slate-600">{expense.created_by_name ?? "—"}</td>
                    <td className="money text-right">{money(expense.amount, settings)}</td>
                    <td>
                      {expense.is_voided ? (
                        <span className="badge-danger" title={expense.void_reason ?? undefined}>
                          Anulado
                        </span>
                      ) : (
                        <span className="badge-success">Válido</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Para anular pagos o gastos ve a{" "}
        <Link href="/pagos" className="underline underline-offset-2">
          Pagos
        </Link>{" "}
        o{" "}
        <Link href="/contabilidad" className="underline underline-offset-2">
          Contabilidad
        </Link>
        . Toda anulación queda registrada en auditoría.
      </p>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <p className="kpi-label">{label}</p>
      <p className="money mt-1 text-navy-900">{value}</p>
    </div>
  );
}
