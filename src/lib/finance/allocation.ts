import { FinanceError, roundHalfUp, type Cents } from "./money";

export interface PaymentAllocation {
  principal: Cents;
  profit: Cents;
}

export interface AllocationContext {
  capital: Cents;
  profit: Cents;
  principalPaid: Cents;
  profitPaid: Cents;
}

/**
 * Reparte un pago entre recuperación de capital y ganancia reconocida.
 *
 * El reparto es proporcional al peso del capital y la ganancia dentro de la
 * deuda total. En el pago que liquida el préstamo se asignan exactamente los
 * saldos restantes para que la suma de porciones cuadre al centavo.
 */
export function allocatePayment(
  amount: Cents,
  context: AllocationContext,
): PaymentAllocation {
  const { capital, profit, principalPaid, profitPaid } = context;

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new FinanceError("INVALID_AMOUNT", "El monto del pago debe ser mayor que cero.");
  }

  const remainingPrincipal = Math.max(capital - principalPaid, 0);
  const remainingProfit = Math.max(profit - profitPaid, 0);
  const remainingTotal = remainingPrincipal + remainingProfit;

  if (remainingTotal <= 0) {
    throw new FinanceError("LOAN_PAID", "El préstamo ya está pagado en su totalidad.");
  }
  if (amount > remainingTotal) {
    throw new FinanceError(
      "OVERPAYMENT",
      "El monto supera el saldo pendiente del préstamo.",
    );
  }

  // Pago final: asignar los saldos exactos.
  if (amount === remainingTotal) {
    return { principal: remainingPrincipal, profit: remainingProfit };
  }

  const totalDebt = capital + profit;
  let principal = totalDebt > 0 ? roundHalfUp((amount * capital) / totalDebt) : 0;
  principal = Math.min(principal, remainingPrincipal, amount);
  let profitPart = amount - principal;

  if (profitPart > remainingProfit) {
    profitPart = remainingProfit;
    principal = amount - profitPart;
  }

  if (principal < 0 || profitPart < 0) {
    throw new FinanceError(
      "ALLOCATION_ERROR",
      "No fue posible distribuir el pago entre capital y ganancia.",
    );
  }

  return { principal, profit: profitPart };
}

/**
 * Ganancias reconocidas de un préstamo: la ganancia proporcional a lo cobrado.
 * No se reconoce la ganancia total por el simple hecho de emitir el préstamo.
 */
export function recognizedProfit(
  capital: Cents,
  profit: Cents,
  paid: Cents,
  totalDebt: Cents,
): Cents {
  if (paid <= 0) return 0;
  if (paid >= totalDebt) return profit;
  if (totalDebt <= 0) return 0;
  return Math.min(profit, roundHalfUp((paid * profit) / totalDebt));
}
