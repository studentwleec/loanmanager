"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";

import { renewLoanAction } from "@/app/actions/renewals";
import { calculateRenewal, suggestRenewalCapital } from "@/lib/finance/renewal";
import { formatMoney, parseMoneyInput, splitEven } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

export function RenewalForm({
  loanId,
  previousCapital,
  previousBalance,
  contractRate,
  profitRate,
  installments,
  defaultFirstDue,
  currencySymbol,
}: {
  loanId: string;
  previousCapital: number;
  previousBalance: number;
  contractRate: number;
  profitRate: number;
  installments: number;
  defaultFirstDue: string;
  currencySymbol: string;
}) {
  const suggested = useMemo(() => {
    const suggestedCents = suggestRenewalCapital(
      Math.round(previousCapital * 100),
      Math.round(previousBalance * 100),
      contractRate,
    );
    return (suggestedCents / 100).toFixed(2);
  }, [previousCapital, previousBalance, contractRate]);

  const [capital, setCapital] = useState(suggested);
  const [firstDueDate, setFirstDueDate] = useState(defaultFirstDue);

  const math = useMemo(() => {
    const capitalCents = parseMoneyInput(capital);
    if (capitalCents === null || capitalCents <= 0) return null;
    try {
      return calculateRenewal({
        newCapital: capitalCents,
        previousBalance: Math.round(previousBalance * 100),
        contractRate,
        profitRate,
      });
    } catch {
      return null;
    }
  }, [capital, previousBalance, contractRate, profitRate]);

  const fmt = (cents: number) =>
    formatMoney(cents, { symbol: currencySymbol, locale: "es-DO" });

  const newInstallment = math ? splitEven(math.totalDebt, installments) : [];

  return (
    <form action={renewLoanAction} className="grid grid-cols-1 gap-5 xl:grid-cols-[1.2fr_1fr]">
      <div className="card card-pad space-y-5">
        <input type="hidden" name="loan_id" value={loanId} />

        <div>
          <label htmlFor="new_capital" className="label">
            Nuevo capital <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-semibold text-slate-400">
              {currencySymbol}
            </span>
            <input
              id="new_capital"
              name="new_capital"
              inputMode="decimal"
              required
              value={capital}
              onChange={(event) => setCapital(event.target.value)}
              className="field pl-12 font-mono"
            />
          </div>
          <p className="hint">
            Sugerido: {fmt(Math.round(Number(suggested) * 100))}. Debe cubrir el saldo
            anterior y el contrato descontado.
          </p>
        </div>

        <div>
          <label htmlFor="first_due_date" className="label">
            Primera fecha de pago del nuevo préstamo <span className="text-red-500">*</span>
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
        </div>

        <div>
          <label htmlFor="notes" className="label">
            Notas de la renovación
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={1000}
            className="field resize-y"
            placeholder="Acuerdos, condiciones o motivo de la renovación"
          />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          Al confirmar: el saldo pendiente del préstamo actual se liquida, el
          préstamo anterior pasa a estado <strong>Renovado</strong>, se crea un
          nuevo préstamo vinculado y se registra el desembolso neto al cliente.
          Esta operación no se puede deshacer.
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-5">
          <a href={`/prestamos/${loanId}`} className="btn-secondary">
            Cancelar
          </a>
          <button type="submit" className="btn-primary" disabled={!math}>
            <RefreshCw className="size-4" /> Confirmar renovación
          </button>
        </div>
      </div>

      <aside className="card card-pad">
        <h2 className="section-title">Vista previa de la renovación</h2>

        {math ? (
          <>
            <dl className="mt-4 space-y-2.5 text-sm">
              <Row label="Saldo anterior absorbido" value={fmt(math.previousBalance)} />
              <Row label="Nuevo contrato" value={fmt(math.contract)} />
              <Row label="Nueva ganancia" value={fmt(math.profit)} />
              <Row label="Nueva deuda total" value={fmt(math.totalDebt)} strong />
              <Row label="Desembolso al cliente" value={fmt(math.disbursed)} strong />
              <Row label="Capital mínimo requerido" value={fmt(math.minimumCapital)} />
            </dl>

            <div className="mt-4 border-t border-slate-200 pt-3">
              <p className="kpi-label mb-2">Nuevas cuotas ({installments})</p>
              <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr>
                      <th className="px-2.5 py-1.5 font-semibold text-slate-500">#</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold text-slate-500">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newInstallment.map((amount, index) => (
                      <tr key={index} className="border-t border-slate-100">
                        <td className="px-2.5 py-1.5 text-slate-500">{index + 1}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-navy-900">
                          {fmt(amount)}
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
            El capital ingresado no es viable. Debe cubrir el saldo anterior (
            {fmt(Math.round(previousBalance * 100))}) más el contrato descontado.
          </p>
        )}
      </aside>
    </form>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={cn("font-mono tabular-nums", strong ? "text-base font-semibold text-navy-900" : "text-navy-800")}>
        {value}
      </dd>
    </div>
  );
}
