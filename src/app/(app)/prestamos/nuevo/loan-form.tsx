"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, Info } from "lucide-react";

import { createLoanAction } from "@/app/actions/loans";
import { calculateLoan, FREQUENCY_LABEL, type Frequency } from "@/lib/finance/loan";
import { formatMoney, parseMoneyInput, percentToRate } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

interface ClientOption {
  id: string;
  code: string;
  full_name: string;
  phone: string;
  collector_id: string | null;
}

interface CollectorOption {
  id: string;
  full_name: string;
}

export function LoanForm({
  clients,
  collectors,
  defaults,
  today,
  defaultFirstDue,
  initialClientId,
  currencySymbol,
}: {
  clients: ClientOption[];
  collectors: CollectorOption[];
  defaults: {
    contractRate: number;
    profitRate: number;
    installments: number;
    frequency: Frequency;
  };
  today: string;
  defaultFirstDue: string;
  initialClientId?: string;
  currencySymbol: string;
}) {
  const [clientId, setClientId] = useState(initialClientId ?? "");
  const [capital, setCapital] = useState("10000");
  const [contractRate, setContractRate] = useState(String(defaults.contractRate * 100));
  const [profitRate, setProfitRate] = useState(String(defaults.profitRate * 100));
  const [installments, setInstallments] = useState(String(defaults.installments));
  const [frequency, setFrequency] = useState<Frequency>(defaults.frequency);
  const [firstDueDate, setFirstDueDate] = useState(defaultFirstDue);
  const [collectorId, setCollectorId] = useState("");

  const selectedClient = clients.find((client) => client.id === clientId);
  const effectiveCollector = collectorId || selectedClient?.collector_id || "";

  const math = useMemo(() => {
    const capitalCents = parseMoneyInput(capital);
    const contract = percentToRate(contractRate);
    const profit = percentToRate(profitRate);
    const count = Number(installments);

    if (capitalCents === null || capitalCents <= 0) return null;
    if (contract === null || profit === null) return null;
    if (!Number.isInteger(count) || count < 1 || count > 60) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate)) return null;

    try {
      return calculateLoan({
        capital: capitalCents,
        contractRate: contract,
        profitRate: profit,
        installments: count,
        frequency,
        firstDueDate,
      });
    } catch {
      return null;
    }
  }, [capital, contractRate, profitRate, installments, frequency, firstDueDate]);

  const fmt = (cents: number) =>
    formatMoney(cents, { symbol: currencySymbol, locale: "es-DO" });

  return (
    <form action={createLoanAction} className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
      <div className="card card-pad space-y-5">
        <div>
          <label htmlFor="client_id" className="label">
            Cliente <span className="text-red-500">*</span>
          </label>
          <select
            id="client_id"
            name="client_id"
            required
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="field"
          >
            <option value="">Selecciona un cliente</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.full_name} · {client.code} · {client.phone}
              </option>
            ))}
          </select>
          {clients.length === 0 ? (
            <p className="error-text">
              No hay clientes activos. Crea un cliente antes de registrar un préstamo.
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="capital" className="label">
              Capital prestado <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-semibold text-slate-400">
                {currencySymbol}
              </span>
              <input
                id="capital"
                name="capital"
                inputMode="decimal"
                required
                value={capital}
                onChange={(event) => setCapital(event.target.value)}
                className="field pl-12 font-mono"
                placeholder="10000.00"
              />
            </div>
            <p className="hint">Monto entregado antes de descontar el contrato.</p>
          </div>

          <div>
            <label htmlFor="installments" className="label">
              Número de cuotas <span className="text-red-500">*</span>
            </label>
            <input
              id="installments"
              name="installments"
              type="number"
              min={1}
              max={60}
              step={1}
              required
              value={installments}
              onChange={(event) => setInstallments(event.target.value)}
              className="field font-mono"
            />
            <p className="hint">Entre 1 y 60 cuotas.</p>
          </div>

          <div>
            <label htmlFor="contract_rate" className="label">
              Contrato descontado (%) <span className="text-red-500">*</span>
            </label>
            <input
              id="contract_rate"
              name="contract_rate"
              inputMode="decimal"
              required
              value={contractRate}
              onChange={(event) => setContractRate(event.target.value)}
              className="field font-mono"
            />
            <p className="hint">Se descuenta del capital al entregar.</p>
          </div>

          <div>
            <label htmlFor="profit_rate" className="label">
              Ganancia (%) <span className="text-red-500">*</span>
            </label>
            <input
              id="profit_rate"
              name="profit_rate"
              inputMode="decimal"
              required
              value={profitRate}
              onChange={(event) => setProfitRate(event.target.value)}
              className="field font-mono"
            />
            <p className="hint">Se suma al capital para formar la deuda total.</p>
          </div>

          <div>
            <label htmlFor="frequency" className="label">
              Frecuencia de pago
            </label>
            <select
              id="frequency"
              name="frequency"
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as Frequency)}
              className="field"
            >
              {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map((key) => (
                <option key={key} value={key}>
                  {FREQUENCY_LABEL[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="collector_id" className="label">
              Cobrador
            </label>
            <select
              id="collector_id"
              name="collector_id"
              value={effectiveCollector}
              onChange={(event) => setCollectorId(event.target.value)}
              className="field"
            >
              <option value="">Sin cobrador asignado</option>
              {collectors.map((collector) => (
                <option key={collector.id} value={collector.id}>
                  {collector.full_name}
                </option>
              ))}
            </select>
            <p className="hint">Si no eliges, se usa el cobrador del cliente.</p>
          </div>

          <div>
            <label htmlFor="start_date" className="label">
              Fecha de entrega
            </label>
            <input
              id="start_date"
              name="start_date"
              type="date"
              required
              defaultValue={today}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="first_due_date" className="label">
              Primera fecha de pago <span className="text-red-500">*</span>
            </label>
            <input
              id="first_due_date"
              name="first_due_date"
              type="date"
              required
              value={firstDueDate}
              onChange={(event) => setFirstDueDate(event.target.value)}
              className="field"
            />
            <p className="hint">Las siguientes cuotas se generan según la frecuencia.</p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="notes" className="label">
              Notas
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={1000}
              className="field resize-y"
              placeholder="Condiciones especiales, referencias, acuerdos…"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-5">
          <Link href="/prestamos" className="btn-secondary">
            Cancelar
          </Link>
          <button type="submit" className="btn-primary" disabled={clients.length === 0 || !math}>
            Crear préstamo
          </button>
        </div>
      </div>

      <aside className="space-y-4">
        <div className="card card-pad">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <Calculator className="size-4" />
            </span>
            <h2 className="section-title">Vista previa financiera</h2>
          </div>

          {math ? (
            <>
              <dl className="mt-4 space-y-2.5 text-sm">
                <Row label="Contrato descontado" value={fmt(math.contract)} />
                <Row label="Ganancia" value={fmt(math.profit)} />
                <Row label="Deuda total" value={fmt(math.totalDebt)} strong />
                <Row label="Monto a entregar" value={fmt(math.disbursed)} strong />
                <Row
                  label="Cuota"
                  value={
                    math.minInstallment === math.maxInstallment
                      ? fmt(math.baseInstallment)
                      : `${fmt(math.minInstallment)} – ${fmt(math.maxInstallment)}`
                  }
                  strong
                />
              </dl>

              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                <p className="flex items-start gap-1.5">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                  El contrato se descuenta del capital entregado. La ganancia se
                  reconoce al cobrar cada cuota, no al crear el préstamo.
                </p>
              </div>

              <div className="mt-4 border-t border-slate-200 pt-3">
                <p className="kpi-label mb-2">Plan de cuotas</p>
                <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr>
                        <th className="px-2.5 py-1.5 font-semibold text-slate-500">#</th>
                        <th className="px-2.5 py-1.5 font-semibold text-slate-500">Vence</th>
                        <th className="px-2.5 py-1.5 text-right font-semibold text-slate-500">Monto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {math.schedule.map((entry) => (
                        <tr key={entry.number} className="border-t border-slate-100">
                          <td className="px-2.5 py-1.5 text-slate-500">{entry.number}</td>
                          <td className="px-2.5 py-1.5 text-slate-600">{entry.dueDate}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-navy-900">
                            {fmt(entry.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              Completa capital, porcentajes, cuotas y fecha para ver el cálculo.
            </p>
          )}
        </div>

        <div className="card card-pad text-xs leading-relaxed text-slate-600">
          <p className="font-semibold text-navy-900">Fórmulas aplicadas</p>
          <p className="mt-1.5 font-mono text-[11px] text-slate-500">
            contrato = capital × {contractRate || 0}%
            <br />
            ganancia = capital × {profitRate || 0}%
            <br />
            total = capital + ganancia
            <br />
            cuota = total ÷ {installments || 0}
          </p>
          <p className="mt-2">
            Los centavos se distribuyen para que la suma de las cuotas sea
            exactamente igual a la deuda total.
          </p>
        </div>
      </aside>
    </form>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={cn("font-mono tabular-nums", strong ? "text-base font-semibold text-navy-900" : "text-navy-800")}>
        {value}
      </dd>
    </div>
  );
}
