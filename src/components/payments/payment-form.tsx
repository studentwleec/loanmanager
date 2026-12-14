"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { HandCoins, Loader2 } from "lucide-react";

import { registerPaymentAction } from "@/app/actions/payments";
import { PAYMENT_METHODS } from "@/lib/constants";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";

export interface PayableInstallment {
  id: string;
  number: number;
  due_date: string;
  amount: number;
  paid_amount: number;
  balance: number;
  effective_status: string;
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full" disabled={pending}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <HandCoins className="size-4" />}
      {pending ? "Registrando…" : "Registrar pago"}
    </button>
  );
}

export function PaymentForm({
  loanId,
  installments,
  currencySymbol,
  idempotencyKey,
}: {
  loanId: string;
  installments: PayableInstallment[];
  currencySymbol: string;
  idempotencyKey: string;
}) {
  const payable = useMemo(
    () => installments.filter((item) => Number(item.balance) > 0 && item.effective_status !== "settled"),
    [installments],
  );

  const [installmentId, setInstallmentId] = useState(payable[0]?.id ?? "");
  const [amount, setAmount] = useState(
    payable[0] ? String(Number(payable[0].balance).toFixed(2)) : "",
  );

  const selected = payable.find((item) => item.id === installmentId);
  const amountCents = parseMoneyInput(amount);
  const maxCents = selected ? Math.round(Number(selected.balance) * 100) : 0;
  const invalid = amountCents !== null && maxCents > 0 && amountCents > maxCents;

  if (payable.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        Este préstamo no tiene cuotas pendientes de cobro.
      </div>
    );
  }

  return (
    <form action={registerPaymentAction} className="space-y-4">
      <input type="hidden" name="loan_id" value={loanId} />
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <input type="hidden" name="back_to" value={`/prestamos/${loanId}`} />

      <div>
        <label htmlFor="installment_id" className="label">
          Cuota a cobrar <span className="text-red-500">*</span>
        </label>
        <select
          id="installment_id"
          name="installment_id"
          required
          value={installmentId}
          onChange={(event) => {
            const next = payable.find((item) => item.id === event.target.value);
            setInstallmentId(event.target.value);
            setAmount(next ? String(Number(next.balance).toFixed(2)) : "");
          }}
          className="field"
        >
          {payable.map((item) => (
            <option key={item.id} value={item.id}>
              Cuota #{item.number} · vence {item.due_date} · balance{" "}
              {formatMoney(Math.round(Number(item.balance) * 100), { symbol: currencySymbol })}
              {item.effective_status === "late" ? " · ATRASADA" : ""}
            </option>
          ))}
        </select>
      </div>

      {selected ? (
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
          <div>
            <p className="text-slate-500">Monto de la cuota</p>
            <p className="money mt-0.5">
              {formatMoney(Math.round(Number(selected.amount) * 100), { symbol: currencySymbol })}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Ya pagado</p>
            <p className="money mt-0.5">
              {formatMoney(Math.round(Number(selected.paid_amount) * 100), { symbol: currencySymbol })}
            </p>
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor="amount" className="label">
          Monto a pagar <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-semibold text-slate-400">
            {currencySymbol}
          </span>
          <input
            id="amount"
            name="amount"
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={`field pl-12 font-mono ${invalid ? "field-error" : ""}`}
          />
        </div>
        {invalid ? (
          <p className="error-text">
            El monto supera el balance de la cuota. Puedes abonar una parte o el total.
          </p>
        ) : (
          <p className="hint">Se permiten pagos parciales. El monto no puede exceder el balance.</p>
        )}
      </div>

      <div>
        <label htmlFor="method" className="label">
          Método de pago
        </label>
        <select id="method" name="method" defaultValue="cash" className="field">
          {PAYMENT_METHODS.map((method) => (
            <option key={method.value} value={method.value}>
              {method.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="notes" className="label">
          Notas
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={500}
          className="field resize-y"
          placeholder="Observaciones del cobro (opcional)"
        />
      </div>

      <SubmitButton />
      <p className="text-center text-[11px] text-slate-400">
        Se generará un recibo único. Esta acción queda registrada en auditoría.
      </p>
    </form>
  );
}
