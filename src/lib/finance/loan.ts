import { addDaysISO, addMonthsISO, isISODate, type ISODate } from "./dates";
import { applyRate, FinanceError, type Cents, splitEven } from "./money";

export type Frequency = "weekly" | "biweekly" | "monthly";

export interface LoanTerms {
  capital: Cents;
  contractRate: number;
  profitRate: number;
  installments: number;
  frequency: Frequency;
  firstDueDate: ISODate;
}

export interface ScheduleEntry {
  number: number;
  dueDate: ISODate;
  amount: Cents;
}

export interface LoanMath {
  capital: Cents;
  contract: Cents;
  profit: Cents;
  totalDebt: Cents;
  disbursed: Cents;
  installmentAmounts: Cents[];
  baseInstallment: Cents;
  minInstallment: Cents;
  maxInstallment: Cents;
  schedule: ScheduleEntry[];
  /** Rendimiento total sobre el capital (contrato + ganancia). */
  totalYieldRate: number;
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  weekly: "Semanal",
  biweekly: "Quincenal",
  monthly: "Mensual",
};

export function frequencyDays(frequency: Frequency): number {
  switch (frequency) {
    case "weekly":
      return 7;
    case "biweekly":
      return 14;
    case "monthly":
      return 30;
  }
}

export function dueDateFor(
  firstDueDate: ISODate,
  index: number,
  frequency: Frequency,
): ISODate {
  if (frequency === "monthly") {
    return addMonthsISO(firstDueDate, index);
  }
  return addDaysISO(firstDueDate, index * frequencyDays(frequency));
}

/**
 * Cálculos obligatorios del préstamo:
 *
 *   contrato  = capital * tasaContrato
 *   ganancia  = capital * tasaGanancia
 *   desembolso = capital - contrato
 *   total     = capital + ganancia
 *   cuota     = total / número de cuotas (redondeo distribuido)
 */
export function calculateLoan(terms: LoanTerms): LoanMath {
  const { capital, contractRate, profitRate, installments, frequency, firstDueDate } =
    terms;

  if (!Number.isInteger(capital) || capital <= 0) {
    throw new FinanceError("INVALID_CAPITAL", "El capital debe ser mayor que cero.");
  }
  if (!Number.isInteger(installments) || installments < 1 || installments > 60) {
    throw new FinanceError(
      "INVALID_INSTALLMENTS",
      "El número de cuotas debe estar entre 1 y 60.",
    );
  }
  if (!Number.isFinite(contractRate) || contractRate < 0 || contractRate >= 1) {
    throw new FinanceError(
      "INVALID_CONTRACT_RATE",
      "El porcentaje contractual debe estar entre 0% y 99%.",
    );
  }
  if (!Number.isFinite(profitRate) || profitRate < 0 || profitRate > 5) {
    throw new FinanceError(
      "INVALID_PROFIT_RATE",
      "El porcentaje de ganancia debe estar entre 0% y 500%.",
    );
  }
  if (!isISODate(firstDueDate)) {
    throw new FinanceError("INVALID_DATE", "La fecha de la primera cuota no es válida.");
  }

  const contract = applyRate(capital, contractRate);
  const profit = applyRate(capital, profitRate);
  const totalDebt = capital + profit;
  const disbursed = capital - contract;

  if (disbursed < 0) {
    throw new FinanceError(
      "NEGATIVE_DISBURSEMENT",
      "El contrato descontado no puede ser mayor que el capital.",
    );
  }

  const installmentAmounts = splitEven(totalDebt, installments);
  const schedule: ScheduleEntry[] = installmentAmounts.map((amount, index) => ({
    number: index + 1,
    dueDate: dueDateFor(firstDueDate, index, frequency),
    amount,
  }));

  return {
    capital,
    contract,
    profit,
    totalDebt,
    disbursed,
    installmentAmounts,
    baseInstallment: installmentAmounts[0] ?? 0,
    minInstallment: Math.min(...installmentAmounts),
    maxInstallment: Math.max(...installmentAmounts),
    schedule,
    totalYieldRate: contractRate + profitRate,
  };
}

export interface LoanProgressInput {
  totalDebt: Cents;
  paid: Cents;
  installments: number;
  paidInstallments: number;
  firstDueDate: ISODate | null;
  frequency: Frequency;
}

export function loanProgress(input: LoanProgressInput) {
  const { totalDebt, paid, installments, paidInstallments, firstDueDate, frequency } =
    input;
  const balance = Math.max(totalDebt - paid, 0);
  const percentPaid = totalDebt > 0 ? Math.min(paid / totalDebt, 1) : 0;
  const nextDueDate = firstDueDate
    ? dueDateFor(firstDueDate, Math.min(paidInstallments, installments - 1), frequency)
    : null;

  return {
    balance,
    percentPaid,
    nextDueDate,
    isComplete: balance === 0,
  };
}
