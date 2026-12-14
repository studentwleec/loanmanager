import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Landmark,
  Plus,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import {
  createExpenseAction,
  registerIncomeAction,
  voidExpenseAction,
} from "@/app/actions/accounting";
import { ConfirmButton } from "@/components/ui/actions";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requireAdmin } from "@/lib/auth";
import { getAccountingData } from "@/lib/data/accounting";
import { getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import {
  EXPENSE_CATEGORIES,
  MOVEMENT_TYPE_LABEL,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
} from "@/lib/constants";
import { todayISO } from "@/lib/finance/dates";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Contabilidad" };

const MOVEMENT_TYPES = [
  "capital_injection",
  "disbursement",
  "payment",
  "payment_void",
  "expense",
  "other_income",
  "renewal_settlement",
  "adjustment",
];

export default async function AccountingPage({ searchParams }: PageProps<"/contabilidad">) {
  await requireAdmin();
  const [settings, params] = await Promise.all([getSettings(), searchParams]);

  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const type = typeof params.type === "string" ? params.type : "all";
  const page = Number(params.page ?? "1") || 1;
  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;

  const data = await getAccountingData({ from, to, type, page });
  const { pnl } = data;
  const today = todayISO(settings.timezone);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contabilidad"
        description="Control de caja, capital, ganancias y gastos. Los importes se registran en el libro diario."
        actions={
          <Link href="/reportes" className="btn-secondary btn-sm">
            <BookOpen className="size-4" /> Ver reportes
          </Link>
        }
      />

      <Flash message={message} error={error} />

      <form action="/contabilidad" className="card card-pad flex flex-wrap items-end gap-3">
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
          <label htmlFor="type" className="label">
            Tipo de movimiento
          </label>
          <select id="type" name="type" defaultValue={type} className="field w-auto py-2 text-xs">
            <option value="all">Todos</option>
            {MOVEMENT_TYPES.map((value) => (
              <option key={value} value={value}>
                {MOVEMENT_TYPE_LABEL[value] ?? value}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary btn-sm">
          Aplicar filtros
        </button>
        <p className="ml-auto text-xs text-slate-500">
          Período {formatDate(data.from)} — {formatDate(data.to)}
        </p>
      </form>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Capital disponible (caja)"
          value={money(pnl.net_cash, settings)}
          hint="Ingresos menos egresos de caja"
          icon={Landmark}
          tone={pnl.net_cash >= 0 ? "brand" : "red"}
        />
        <KpiCard
          label="Capital recuperado"
          value={money(pnl.capital_recovered, settings)}
          hint="Porción de capital en los cobros"
          icon={Wallet}
          tone="navy"
        />
        <KpiCard
          label="Ganancia reconocida"
          value={money(pnl.profit_earned, settings)}
          hint="Reconocida al cobrar, no al prestar"
          icon={TrendingUp}
          tone="green"
        />
        <KpiCard
          label="Gastos del período"
          value={money(pnl.expenses, settings)}
          hint="Gastos válidos registrados"
          icon={TrendingDown}
          tone={pnl.expenses > 0 ? "red" : "slate"}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="section-title">Estado de resultados del período</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Separación entre capital, contrato y ganancia reconocida.
            </p>
          </div>
          <dl className="divide-y divide-slate-100 text-sm">
            <Line label="Cobros recibidos" value={money(pnl.payments_collected, settings)} />
            <Line label="Capital recuperado" value={money(pnl.capital_recovered, settings)} tone="text-slate-600" />
            <Line label="Ganancia reconocida" value={money(pnl.profit_earned, settings)} tone="text-emerald-700" />
            <Line label="Ingreso por contrato (descuentos)" value={money(pnl.contract_income, settings)} />
            <Line label="Otros ingresos" value={money(pnl.other_income, settings)} />
            <Line label="Gastos" value={`− ${money(pnl.expenses, settings)}`} tone="text-red-700" />
            <Line
              label="Resultado neto (ingresos − gastos)"
              value={money(pnl.net_income, settings)}
              strong
            />
            <Line label="Aportes de capital" value={money(pnl.capital_injections, settings)} tone="text-slate-600" />
            <Line label="Desembolsos de préstamos" value={`− ${money(pnl.disbursements, settings)}`} tone="text-red-700" />
            <Line label="Entradas de caja" value={money(pnl.cash_in, settings)} />
            <Line label="Salidas de caja" value={`− ${money(pnl.cash_out, settings)}`} />
            <Line label="Caja neta" value={money(pnl.net_cash, settings)} strong />
          </dl>
        </div>

        <div className="space-y-4">
          <div className="card card-pad">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-red-50 text-red-600">
                <ArrowUpRight className="size-4" />
              </span>
              <h2 className="section-title">Registrar gasto</h2>
            </div>
            <form action={createExpenseAction} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="expense_date" className="label">
                    Fecha
                  </label>
                  <input
                    id="expense_date"
                    name="expense_date"
                    type="date"
                    defaultValue={today}
                    required
                    className="field py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="expense_category" className="label">
                    Categoría
                  </label>
                  <select id="expense_category" name="category" required className="field py-2 text-xs" defaultValue="Operativos">
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="expense_description" className="label">
                  Descripción
                </label>
                <input
                  id="expense_description"
                  name="description"
                  required
                  minLength={3}
                  maxLength={250}
                  className="field py-2 text-xs"
                  placeholder="Ej. Combustible para cobros"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="expense_amount" className="label">
                    Monto ({settings.currency_symbol})
                  </label>
                  <input
                    id="expense_amount"
                    name="amount"
                    inputMode="decimal"
                    required
                    className="field py-2 font-mono text-xs"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label htmlFor="expense_method" className="label">
                    Método
                  </label>
                  <select id="expense_method" name="method" defaultValue="cash" className="field py-2 text-xs">
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button type="submit" className="btn-primary btn-sm w-full">
                <Plus className="size-4" /> Registrar gasto
              </button>
            </form>
          </div>

          <div className="card card-pad">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                <ArrowDownLeft className="size-4" />
              </span>
              <h2 className="section-title">Registrar ingreso de caja</h2>
            </div>
            <form action={registerIncomeAction} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="movement_date" className="label">
                    Fecha
                  </label>
                  <input
                    id="movement_date"
                    name="movement_date"
                    type="date"
                    defaultValue={today}
                    required
                    className="field py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="income_type" className="label">
                    Tipo
                  </label>
                  <select id="income_type" name="type" defaultValue="capital_injection" className="field py-2 text-xs">
                    <option value="capital_injection">Aporte de capital</option>
                    <option value="other_income">Otro ingreso</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="income_description" className="label">
                  Descripción
                </label>
                <input
                  id="income_description"
                  name="description"
                  required
                  minLength={3}
                  maxLength={250}
                  className="field py-2 text-xs"
                  placeholder="Ej. Capital inicial de caja"
                />
              </div>
              <div>
                <label htmlFor="income_amount" className="label">
                  Monto ({settings.currency_symbol})
                </label>
                <input
                  id="income_amount"
                  name="amount"
                  inputMode="decimal"
                  required
                  className="field py-2 font-mono text-xs"
                  placeholder="0.00"
                />
              </div>
              <button type="submit" className="btn-secondary btn-sm w-full">
                <Plus className="size-4" /> Registrar ingreso
              </button>
            </form>
          </div>
        </div>
      </section>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="section-title">Libro de caja</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Movimientos con referencia al préstamo, pago o gasto que los origina.
            </p>
          </div>
          <span className="text-xs text-slate-500">{data.movementTotal} movimiento(s)</span>
        </div>

        {data.movements.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="size-5" />}
            title="Sin movimientos en el período"
            description="Ajusta las fechas o registra gastos e ingresos para ver movimientos."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Descripción</th>
                  <th className="text-right">Monto</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Ganancia</th>
                  <th className="text-right">Contrato</th>
                  <th>Efecto</th>
                  <th>Referencia</th>
                </tr>
              </thead>
              <tbody>
                {data.movements.map((movement) => (
                  <tr key={movement.id}>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(movement.movement_date)}</td>
                    <td className="whitespace-nowrap text-xs font-medium text-navy-800">
                      {MOVEMENT_TYPE_LABEL[movement.type] ?? movement.type}
                    </td>
                    <td className="max-w-[260px] truncate text-xs text-slate-600">
                      {movement.description}
                    </td>
                    <td className="money text-right">{money(movement.amount, settings)}</td>
                    <td className="money text-right text-slate-500">
                      {Number(movement.capital_portion) > 0 ? money(movement.capital_portion, settings) : "—"}
                    </td>
                    <td className="money text-right text-emerald-700">
                      {Number(movement.profit_portion) > 0 ? money(movement.profit_portion, settings) : "—"}
                    </td>
                    <td className="money text-right text-slate-500">
                      {Number(movement.contract_portion) > 0 ? money(movement.contract_portion, settings) : "—"}
                    </td>
                    <td>
                      {movement.direction === "in" ? (
                        <span className="badge-success">Entrada</span>
                      ) : movement.direction === "out" ? (
                        <span className="badge-danger">Salida</span>
                      ) : (
                        <span className="badge-neutral">Informativo</span>
                      )}
                    </td>
                    <td className="text-xs text-slate-500">
                      {movement.reference_type === "payment" && movement.reference_id ? (
                        <Link href={`/recibos/${movement.reference_id}`} className="font-medium text-brand-700">
                          Ver recibo
                        </Link>
                      ) : movement.reference_type === "loan" && movement.reference_id ? (
                        <Link href={`/prestamos/${movement.reference_id}`} className="font-medium text-brand-700">
                          Ver préstamo
                        </Link>
                      ) : (
                        <span className="text-slate-400">{movement.reference_type ?? "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          pageCount={Math.max(1, Math.ceil(data.movementTotal / 20))}
          basePath="/contabilidad"
          params={{ from: data.from, to: data.to, type: type === "all" ? undefined : type }}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="section-title">Gastos del período</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Los gastos no se eliminan: se anulan con motivo y quedan auditados.
            </p>
          </div>
          <span className="text-xs text-slate-500">{data.expenses.length} gasto(s)</span>
        </div>

        {data.expenses.length === 0 ? (
          <EmptyState icon={<ReceiptText className="size-5" />} title="Sin gastos registrados" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Descripción</th>
                  <th>Método</th>
                  <th className="text-right">Monto</th>
                  <th>Estado</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td className="whitespace-nowrap text-xs">{formatDate(expense.expense_date)}</td>
                    <td className="text-xs">{expense.category}</td>
                    <td className="max-w-[260px] truncate text-xs text-slate-600">{expense.description}</td>
                    <td className="text-xs">{PAYMENT_METHOD_LABEL[expense.method] ?? expense.method}</td>
                    <td className="money text-right">{money(expense.amount, settings)}</td>
                    <td>
                      {expense.is_voided ? (
                        <span className="badge-danger">Anulado</span>
                      ) : (
                        <span className="badge-success">Válido</span>
                      )}
                    </td>
                    <td className="text-right">
                      {expense.is_voided ? (
                        <span className="text-xs text-slate-400">{expense.void_reason}</span>
                      ) : (
                        <form action={voidExpenseAction} className="flex items-center justify-end gap-1">
                          <input type="hidden" name="expense_id" value={expense.id} />
                          <input
                            name="reason"
                            required
                            minLength={5}
                            placeholder="Motivo"
                            className="field w-32 py-1 text-[11px]"
                            aria-label="Motivo de anulación"
                          />
                          <ConfirmButton message="¿Anular este gasto? Se registrará un reverso en caja y quedará auditado.">
                            Anular
                          </ConfirmButton>
                        </form>
                      )}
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

function Line({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-2.5">
      <dt className={strong ? "font-semibold text-navy-900" : "text-slate-500"}>{label}</dt>
      <dd
        className={
          strong
            ? "money text-base font-semibold text-navy-900"
            : `money ${tone ?? "text-navy-800"}`
        }
      >
        {value}
      </dd>
    </div>
  );
}
