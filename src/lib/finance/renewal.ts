import { applyRate, FinanceError, roundHalfUp, type Cents } from "./money";

export interface RenewalInput {
  newCapital: Cents;
  previousBalance: Cents;
  contractRate: number;
  profitRate: number;
}

export interface RenewalMath {
  newCapital: Cents;
  previousBalance: Cents;
  contract: Cents;
  profit: Cents;
  totalDebt: Cents;
  disbursed: Cents;
  minimumCapital: Cents;
  isViable: boolean;
}

/**
 * Calcula una renovación:
 *
 *   nuevo_contrato    = nuevo_capital * tasaContrato
 *   nueva_ganancia    = nuevo_capital * tasaGanancia
 *   nuevo_total       = nuevo_capital + nueva_ganancia
 *   nuevo_desembolso  = nuevo_capital - balance_anterior - nuevo_contrato
 *
 * El desembolso no puede ser negativo: el nuevo capital debe cubrir el saldo
 * anterior y el contrato descontado.
 */
export function calculateRenewal(input: RenewalInput): RenewalMath {
  const { newCapital, previousBalance, contractRate, profitRate } = input;

  if (!Number.isInteger(newCapital) || newCapital <= 0) {
    throw new FinanceError("INVALID_CAPITAL", "El nuevo capital debe ser mayor que cero.");
  }
  if (!Number.isInteger(previousBalance) || previousBalance < 0) {
    throw new FinanceError("INVALID_BALANCE", "El balance anterior no es válido.");
  }
  if (!Number.isFinite(contractRate) || contractRate < 0 || contractRate >= 1) {
    throw new FinanceError("INVALID_CONTRACT_RATE", "El porcentaje contractual no es válido.");
  }
  if (!Number.isFinite(profitRate) || profitRate < 0 || profitRate > 5) {
    throw new FinanceError("INVALID_PROFIT_RATE", "El porcentaje de ganancia no es válido.");
  }

  const contract = applyRate(newCapital, contractRate);
  const profit = applyRate(newCapital, profitRate);
  const totalDebt = newCapital + profit;
  const disbursed = newCapital - previousBalance - contract;
  const minimumCapital = minimumRenewalCapital(previousBalance, contractRate);

  if (disbursed < 0) {
    throw new FinanceError(
      "RENEWAL_CAPITAL_TOO_LOW",
      `El nuevo capital no cubre el saldo anterior y el contrato. Mínimo requerido: ${minimumCapital} centavos.`,
    );
  }

  return {
    newCapital,
    previousBalance,
    contract,
    profit,
    totalDebt,
    disbursed,
    minimumCapital,
    isViable: true,
  };
}

/**
 * Capital mínimo para que `capital - round(capital * tasa) >= balance`.
 * Se calcula una cota y se ajusta al centavo para cubrir el redondeo.
 */
export function minimumRenewalCapital(
  previousBalance: Cents,
  contractRate: number,
): Cents {
  if (previousBalance <= 0) return 0;
  if (contractRate <= 0) return previousBalance;

  let candidate = Math.max(1, Math.ceil(previousBalance / (1 - contractRate)));
  while (candidate - applyRate(candidate, contractRate) < previousBalance) {
    candidate += 1;
  }
  while (
    candidate > 1 &&
    candidate - 1 - applyRate(candidate - 1, contractRate) >= previousBalance
  ) {
    candidate -= 1;
  }
  return candidate;
}

/**
 * Capital sugerido: el capital anterior, siempre que sea viable. Si no lo es,
 * se sugiere el mínimo que cubre el saldo y el contrato, redondeado hacia
 * arriba a la unidad monetaria.
 */
export function suggestRenewalCapital(
  previousCapital: Cents,
  previousBalance: Cents,
  contractRate: number,
): Cents {
  const minimum = minimumRenewalCapital(previousBalance, contractRate);
  const suggested = Math.max(previousCapital, minimum);
  return Math.ceil(suggested / 100) * 100;
}

/** Verifica que un pago no exceda el saldo y devuelve el balance resultante. */
export function balanceAfterPayment(balance: Cents, amount: Cents): Cents {
  if (amount <= 0) {
    throw new FinanceError("INVALID_AMOUNT", "El monto debe ser mayor que cero.");
  }
  if (amount > balance) {
    throw new FinanceError("OVERPAYMENT", "El pago excede el balance pendiente.");
  }
  return roundHalfUp(balance - amount);
}
