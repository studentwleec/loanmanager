import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeDollarSign,
  CalendarClock,
  CalendarDays,
  CircleDollarSign,
  HandCoins,
  Landmark,
  ListChecks,
  PiggyBank,
  Plus,
  ReceiptText,
  RefreshCw,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { CollectionsChart, EvolutionChart } from "@/components/charts/dashboard-charts";
import { InstallmentStatusBadge } from "@/components/ui/badges";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/data/dashboard";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Panel general" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const [user, settings, data, params] = await Promise.all([
    requireUser(),
    getSettings(),
    getDashboardData(),
    searchParams,
  ]);

  const { metrics, series, daily, recentPayments, upcoming, overdue } = data;
  const isAdmin = user.role === "admin";
  const error =
    params.denied === "1"
      ? "No tienes permisos para acceder a esa sección."
      : typeof params.error === "string"
        ? params.error
        : null;
  const message = typeof params.message === "string" ? params.message : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hola, ${user.full_name.split(" ")[0]}`}
        description={
          isAdmin
            ? "Resumen financiero de tu cartera, cobros del día y evolución del negocio."
            : "Resumen de tus clientes asignados, cuotas por cobrar y pagos registrados."
        }
        actions={
          <>
            {isAdmin ? (
              <Link href="/prestamos/nuevo" className="btn-secondary btn-sm">
                <Plus className="size-4" /> Nuevo préstamo
              </Link>
            ) : null}
            <Link href="/pagos/nuevo" className="btn-primary btn-sm">
              <HandCoins className="size-4" /> Registrar cobro
            </Link>
          </>
        }
      />

      <Flash message={message} error={error} />

      {metrics.overdue_amount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4" />
            <strong>{metrics.overdue_installments}</strong> cuota(s) atrasada(s) por{" "}
            <strong>{money(metrics.overdue_amount, settings)}</strong>.
          </span>
          <Link href="/prestamos?status=active" className="font-semibold underline underline-offset-2">
            Ver préstamos
          </Link>
        </div>
      ) : null}

      {/* KPIs principales */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isAdmin ? (
          <KpiCard
            label="Capital disponible"
            value={money(metrics.cash_balance, settings)}
            hint="Efectivo neto en caja"
            icon={Landmark}
            tone={metrics.cash_balance >= 0 ? "brand" : "red"}
            href="/contabilidad"
          />
        ) : null}
        <KpiCard
          label="Capital prestado"
          value={money(metrics.capital_outstanding, settings)}
          hint="Capital por recuperar en préstamos activos"
          icon={Wallet}
          tone="navy"
          href="/prestamos?status=active"
        />
        <KpiCard
          label="Capital recuperado"
          value={money(metrics.capital_recovered, settings)}
          hint="Incluye renovaciones"
          icon={PiggyBank}
          tone="green"
        />
        <KpiCard
          label="Dinero pendiente"
          value={money(metrics.pending_money, settings)}
          hint="Balance total por cobrar"
          icon={CircleDollarSign}
          tone="amber"
          href="/prestamos?status=active"
        />
        <KpiCard
          label="Ganancias proyectadas"
          value={money(metrics.profit_projected, settings)}
          hint="Ganancia pendiente de los préstamos activos"
          icon={Target}
          tone="brand"
        />
        <KpiCard
          label="Ganancias cobradas"
          value={money(metrics.profit_collected, settings)}
          hint="Ganancia reconocida por cobros"
          icon={TrendingUp}
          tone="green"
        />
        <KpiCard
          label="Cobrado hoy"
          value={money(metrics.collected_today, settings)}
          hint={`${metrics.due_today_count} cuota(s) vencen hoy`}
          icon={HandCoins}
          tone="green"
          href="/pagos"
        />
        <KpiCard
          label="Cobrado este mes"
          value={money(metrics.collected_month, settings)}
          hint="Pagos activos del mes en curso"
          icon={CalendarDays}
          tone="navy"
        />
      </section>

      {/* KPIs secundarios */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Préstamos activos" value={String(metrics.active_loans)} icon={Wallet} tone="brand" href="/prestamos?status=active" />
        <KpiCard label="Clientes" value={String(metrics.total_clients)} icon={Users} tone="navy" href="/clientes" />
        <KpiCard label="Cuotas pendientes" value={String(metrics.pending_installments)} icon={ListChecks} tone="amber" />
        <KpiCard label="Cuotas atrasadas" value={String(metrics.overdue_installments)} icon={CalendarClock} tone={metrics.overdue_installments > 0 ? "red" : "slate"} />
        <KpiCard label="Renovaciones disponibles" value={String(metrics.renewals_available)} icon={RefreshCw} tone="green" href="/renovaciones" />
        {isAdmin ? (
          <KpiCard label="Ingreso por contrato" value={money(metrics.contract_income, settings)} icon={BadgeDollarSign} tone="brand" href="/contabilidad" />
        ) : (
          <KpiCard label="Cobros del mes" value={money(metrics.collected_month, settings)} icon={ReceiptText} tone="brand" href="/pagos" />
        )}
      </section>

      {/* Gráficos */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">Cobros de los últimos 7 días</h2>
              <p className="mt-0.5 text-xs text-slate-500">Pagos activos registrados por día</p>
            </div>
            <Link href="/pagos" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
              Ver pagos
            </Link>
          </div>
          <div className="px-2 py-4">
            <CollectionsChart data={daily} symbol={settings.currency_symbol} />
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">Evolución financiera</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Cobrado, capital recuperado y ganancia por semana
              </p>
            </div>
            {isAdmin ? (
              <Link href="/reportes" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
                Reportes
              </Link>
            ) : null}
          </div>
          <div className="px-2 py-4">
            <EvolutionChart data={series} symbol={settings.currency_symbol} />
          </div>
        </div>
      </section>

      {/* Listas */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">Próximas cuotas</h2>
              <p className="mt-0.5 text-xs text-slate-500">Cuotas pendientes o parciales más cercanas</p>
            </div>
            <Link href="/pagos/nuevo" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
              Cobrar
            </Link>
          </div>

          {upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="size-5" />}
              title="No hay cuotas pendientes"
              description="Cuando registres préstamos, sus cuotas aparecerán aquí."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((installment) => (
                <li key={installment.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-bold text-navy-700">
                    #{installment.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/prestamos/${installment.loan_id}`}
                      className="block truncate text-sm font-medium text-navy-900 hover:text-brand-700"
                    >
                      {installment.client_name}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {installment.loan_number} · vence {formatDate(installment.due_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="money text-navy-900">{money(installment.balance, settings)}</p>
                    <InstallmentStatusBadge status={installment.effective_status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="section-title">Cobros recientes</h2>
              <Link href="/pagos" className="text-xs font-semibold text-brand-700 hover:text-brand-800">
                Ver todos
              </Link>
            </div>
            {recentPayments.length === 0 ? (
              <EmptyState
                icon={<ReceiptText className="size-5" />}
                title="Aún no hay cobros"
                description="Los pagos registrados aparecerán en esta lista."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                      <ReceiptText className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/recibos/${payment.id}`}
                        className="block truncate text-sm font-medium text-navy-900 hover:text-brand-700"
                      >
                        {payment.client_name}
                      </Link>
                      <p className="truncate text-xs text-slate-500">
                        {payment.payment_code} · {formatDateTime(payment.paid_at)}
                      </p>
                    </div>
                    <p className="money text-emerald-700">{money(payment.amount, settings)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {overdue.length > 0 ? (
            <div className="card overflow-hidden border-red-200">
              <div className="flex items-center gap-2 border-b border-red-100 bg-red-50/60 px-5 py-3.5">
                <AlertTriangle className="size-4 text-red-600" />
                <h2 className="text-sm font-semibold text-red-800">Cuotas atrasadas</h2>
              </div>
              <ul className="divide-y divide-slate-100">
                {overdue.map((installment) => (
                  <li key={installment.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/prestamos/${installment.loan_id}`}
                        className="block truncate text-sm font-medium text-navy-900 hover:text-brand-700"
                      >
                        {installment.client_name}
                      </Link>
                      <p className="truncate text-xs text-slate-500">
                        Cuota #{installment.number} · venció {formatDate(installment.due_date)}
                      </p>
                    </div>
                    <p className="money text-red-700">{money(installment.balance, settings)}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>

      {isAdmin ? (
        <section className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Resumen contable del mes</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Separación entre capital, contrato y ganancia reconocida.
              </p>
            </div>
            <Link href="/contabilidad" className="btn-secondary btn-sm">
              Ir a contabilidad <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="kpi-label">Contrato</p>
              <p className="money mt-1 text-navy-900">{money(metrics.contract_income, settings)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="kpi-label">Ganancia cobrada</p>
              <p className="money mt-1 text-emerald-700">{money(metrics.profit_collected, settings)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="kpi-label">Gastos del mes</p>
              <p className="money mt-1 text-red-700">{money(metrics.expenses_month, settings)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="kpi-label">Caja neta</p>
              <p className="money mt-1 text-navy-900">{money(metrics.cash_balance, settings)}</p>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
