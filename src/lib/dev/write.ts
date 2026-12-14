import { randomUUID } from "node:crypto";

import type { Frequency } from "@/lib/finance/loan";
import { allocatePayment } from "@/lib/finance/allocation";
import { calculateLoan } from "@/lib/finance/loan";
import { calculateRenewal } from "@/lib/finance/renewal";
import type { CurrentUser, PaymentMethod } from "@/lib/types";
import {
  audit,
  devAll,
  devGet,
  devRun,
  devTransaction,
  nextCounter,
  nowISO,
} from "./db";
import { hashPassword } from "./password";
import type {
  DevClientRow,
  DevExpenseRow,
  DevInstallmentRow,
  DevLoanRow,
  DevPaymentRow,
  DevRenewalRow,
  DevSettingsRow,
  DevUserRow,
} from "./rows";

function settings(): DevSettingsRow {
  const row = devGet<DevSettingsRow>("select * from business_settings where id = 1");
  if (!row) throw new Error("La configuración local no está inicializada.");
  return row;
}

function nextClientCode(prefix: string) {
  const value = nextCounter("client");
  return `${prefix}-${String(value).padStart(5, "0")}`;
}

function nextLoanNumber(prefix: string, year: string) {
  const value = nextCounter(`loan-${year}`);
  return `${prefix}-${year}-${String(value).padStart(5, "0")}`;
}

function nextReceiptCode(prefix: string, year: string) {
  const value = nextCounter(`receipt-${year}`);
  return {
    number: value,
    code: `${prefix}-${year}-${String(value).padStart(6, "0")}`,
  };
}

function movement(input: {
  type: string;
  direction: "in" | "out" | "none";
  amount: number;
  capital?: number;
  profit?: number;
  contract?: number;
  referenceType?: string | null;
  referenceId?: string | null;
  description: string;
  actorId: string;
  date?: string;
}) {
  const timestamp = nowISO();
  devRun(
    `insert into cash_movements (
      movement_date, type, direction, amount, capital_portion, profit_portion,
      contract_portion, reference_type, reference_id, description, created_by, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.date ?? timestamp,
    input.type,
    input.direction,
    input.amount,
    input.capital ?? 0,
    input.profit ?? 0,
    input.contract ?? 0,
    input.referenceType ?? null,
    input.referenceId ?? null,
    input.description,
    input.actorId,
    timestamp,
  );
}

export interface CreateClientInput {
  fullName: string;
  phone: string;
  address: string | null;
  notes: string | null;
  collectorId: string | null;
  status: "active" | "inactive";
}

export function devCreateClient(input: CreateClientInput, actor: CurrentUser): string {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const id = randomUUID();
  const timestamp = nowISO();
  devTransaction(() => {
    if (input.collectorId) {
      const collector = devGet<DevUserRow>("select id from users where id = ?", input.collectorId);
      if (!collector) throw new Error("El cobrador seleccionado no existe.");
    }
    const code = nextClientCode(settings().client_prefix.toUpperCase());
    devRun(
      `insert into clients (id, code, full_name, phone, address, notes, status, collector_id,
        created_by, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      code,
      input.fullName,
      input.phone,
      input.address,
      input.notes,
      input.status,
      input.collectorId,
      actor.id,
      timestamp,
      timestamp,
    );
    audit(actor.id, "client.created", "client", id, {
      code,
      full_name: input.fullName,
    });
  });
  return id;
}

export function devUpdateClient(
  id: string,
  input: CreateClientInput,
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const existing = devGet<DevClientRow>("select * from clients where id = ?", id);
  if (!existing) throw new Error("El cliente no existe.");
  devRun(
    `update clients set full_name = ?, phone = ?, address = ?, notes = ?, status = ?,
       collector_id = ?, updated_at = ? where id = ?`,
    input.fullName,
    input.phone,
    input.address,
    input.notes,
    input.status,
    input.collectorId,
    nowISO(),
    id,
  );
  audit(actor.id, "client.updated", "client", id, { full_name: input.fullName });
}

export function devToggleClientStatus(
  id: string,
  status: "active" | "inactive",
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  devRun("update clients set status = ?, updated_at = ? where id = ?", status, nowISO(), id);
  audit(actor.id, "client.status", "client", id, { status });
}

export interface CreateLoanInput {
  clientId: string;
  capitalCents: number;
  contractRate: number;
  profitRate: number;
  installments: number;
  frequency: Frequency;
  startDate: string;
  firstDueDate: string;
  collectorId: string | null;
  notes: string | null;
}

export function devCreateLoan(
  input: CreateLoanInput,
  actor: CurrentUser,
): { id: string; loan_number: string } {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const client = devGet<DevClientRow>("select * from clients where id = ?", input.clientId);
  if (!client) throw new Error("El cliente no existe.");
  if (client.status !== "active") {
    throw new Error("El cliente está inactivo y no puede recibir préstamos.");
  }
  if (input.collectorId) {
    const collector = devGet<DevUserRow>("select id from users where id = ?", input.collectorId);
    if (!collector) throw new Error("El cobrador seleccionado no existe.");
  }

  const math = calculateLoan({
    capital: input.capitalCents,
    contractRate: input.contractRate,
    profitRate: input.profitRate,
    installments: input.installments,
    frequency: input.frequency,
    firstDueDate: input.firstDueDate,
  });

  const id = randomUUID();
  const timestamp = nowISO();
  const prefix = settings().loan_prefix.toUpperCase();
  const year = input.startDate.slice(0, 4);
  let loanNumber = "";

  devTransaction(() => {
    loanNumber = nextLoanNumber(prefix, year);
    devRun(
      `insert into loans (
        id, loan_number, client_id, collector_id, parent_loan_id, capital, contract_rate,
        profit_rate, contract_amount, profit_amount, total_debt, disbursed_amount,
        installment_amount, installments_count, frequency, start_date, first_due_date,
        status, notes, created_by, created_at, updated_at
      ) values (?, ?, ?, ?, null, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      id,
      loanNumber,
      input.clientId,
      input.collectorId || client.collector_id,
      math.capital,
      input.contractRate,
      input.profitRate,
      math.contract,
      math.profit,
      math.totalDebt,
      math.disbursed,
      math.baseInstallment,
      input.installments,
      input.frequency,
      input.startDate,
      input.firstDueDate,
      input.notes,
      actor.id,
      timestamp,
      timestamp,
    );

    for (const entry of math.schedule) {
      devRun(
        `insert into installments (id, loan_id, number, due_date, amount, paid_amount, status, created_at)
         values (?, ?, ?, ?, ?, 0, 'pending', ?)`,
        randomUUID(),
        id,
        entry.number,
        entry.dueDate,
        entry.amount,
        timestamp,
      );
    }

    movement({
      type: "disbursement",
      direction: "out",
      amount: math.disbursed,
      capital: math.disbursed,
      referenceType: "loan",
      referenceId: id,
      description: `Desembolso del préstamo ${loanNumber}`,
      actorId: actor.id,
    });
    if (math.contract > 0) {
      movement({
        type: "contract_income",
        direction: "none",
        amount: math.contract,
        contract: math.contract,
        referenceType: "loan",
        referenceId: id,
        description: `Contrato descontado del préstamo ${loanNumber}`,
        actorId: actor.id,
      });
    }

    audit(actor.id, "loan.created", "loan", id, {
      loan_number: loanNumber,
      client_id: input.clientId,
      capital: math.capital,
      contract: math.contract,
      profit: math.profit,
      total_debt: math.totalDebt,
      installments: input.installments,
    });
  });

  return { id, loan_number: loanNumber };
}

export interface RegisterPaymentInput {
  installmentId: string;
  amountCents: number;
  method: PaymentMethod;
  notes: string | null;
  idempotencyKey: string;
}

export function devRegisterPayment(
  input: RegisterPaymentInput,
  actor: CurrentUser,
): { id: string; payment_code: string } {
  const existing = devGet<DevPaymentRow>(
    "select * from payments where idempotency_key = ?",
    input.idempotencyKey,
  );
  if (existing) {
    return { id: existing.id, payment_code: existing.payment_code };
  }

  const paymentId = randomUUID();
  const timestamp = nowISO();

  return devTransaction(() => {
    const existingNow = devGet<DevPaymentRow>(
      "select * from payments where idempotency_key = ?",
      input.idempotencyKey,
    );
    if (existingNow) {
      return { id: existingNow.id, payment_code: existingNow.payment_code };
    }

    const installment = devGet<DevInstallmentRow>(
      "select * from installments where id = ?",
      input.installmentId,
    );
    if (!installment) throw new Error("La cuota no existe.");
    const loan = devGet<DevLoanRow>("select * from loans where id = ?", installment.loan_id);
    if (!loan) throw new Error("El préstamo no existe.");

    if (actor.role !== "admin" && loan.collector_id !== actor.id) {
      throw new Error("No tienes acceso a este préstamo.");
    }
    if (loan.status !== "active") {
      throw new Error("El préstamo no está activo y no admite pagos.");
    }
    if (installment.status === "settled") {
      throw new Error("La cuota fue refinanciada en una renovación.");
    }
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
      throw new Error("El monto del pago debe ser mayor que cero.");
    }
    if (input.amountCents > installment.amount - installment.paid_amount) {
      throw new Error("El monto supera el balance de la cuota seleccionada.");
    }

    const payments = devAllLoanPayments(loan.id);
    const principalPaid = payments.reduce((sum, p) => sum + p.principal_portion, 0);
    const profitPaid = payments.reduce((sum, p) => sum + p.profit_portion, 0);
    const loanPaid = payments.reduce((sum, p) => sum + p.amount, 0);
    const remainingPrincipal = loan.capital - principalPaid;
    const remainingProfit = loan.profit_amount - profitPaid;
    const remainingTotal = remainingPrincipal + remainingProfit;
    if (input.amountCents > remainingTotal) {
      throw new Error("El monto supera el balance pendiente del préstamo.");
    }

    const allocation = allocatePayment(input.amountCents, {
      capital: loan.capital,
      profit: loan.profit_amount,
      principalPaid,
      profitPaid,
    });

    const balanceAfter = loan.total_debt - (loanPaid + input.amountCents);
    const newPaid = installment.paid_amount + input.amountCents;
    const newStatus =
      newPaid >= installment.amount ? "paid" : newPaid > 0 ? "partial" : "pending";

    const receipt = nextReceiptCode(
      settings().receipt_prefix.toUpperCase(),
      timestamp.slice(0, 4),
    );

    devRun(
      `insert into payments (
        id, payment_code, receipt_number, loan_id, installment_id, amount,
        principal_portion, profit_portion, balance_after, method, notes, paid_at,
        collector_id, created_by, idempotency_key, status, created_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      paymentId,
      receipt.code,
      receipt.number,
      loan.id,
      installment.id,
      input.amountCents,
      allocation.principal,
      allocation.profit,
      balanceAfter,
      input.method,
      input.notes,
      timestamp,
      actor.id,
      actor.id,
      input.idempotencyKey,
      timestamp,
    );

    devRun(
      "update installments set paid_amount = ?, status = ? where id = ?",
      newPaid,
      newStatus,
      installment.id,
    );
    devRun(
      `update loans set status = ?, paid_at = ?, updated_at = ? where id = ?`,
      balanceAfter === 0 ? "paid" : loan.status,
      balanceAfter === 0 ? timestamp : loan.paid_at,
      timestamp,
      loan.id,
    );

    movement({
      type: "payment",
      direction: "in",
      amount: input.amountCents,
      capital: allocation.principal,
      profit: allocation.profit,
      referenceType: "payment",
      referenceId: paymentId,
      description: `Cobro de cuota ${installment.number} del préstamo ${loan.loan_number}`,
      actorId: actor.id,
    });

    audit(actor.id, "payment.created", "payment", paymentId, {
      payment_code: receipt.code,
      loan_id: loan.id,
      loan_number: loan.loan_number,
      installment_number: installment.number,
      amount: input.amountCents,
      principal: allocation.principal,
      profit: allocation.profit,
      method: input.method,
    });

    return { id: paymentId, payment_code: receipt.code };
  });
}

function devAllLoanPayments(loanId: string) {
  return devAll<DevPaymentRow>(
    "select * from payments where loan_id = ? and status = 'active'",
    loanId,
  );
}

export function devVoidPayment(paymentId: string, reason: string, actor: CurrentUser) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const timestamp = nowISO();

  devTransaction(() => {
    const payment = devGet<DevPaymentRow>("select * from payments where id = ?", paymentId);
    if (!payment) throw new Error("El pago no existe.");
    if (payment.status === "voided") throw new Error("El pago ya fue anulado.");
    const loan = devGet<DevLoanRow>("select * from loans where id = ?", payment.loan_id);
    if (!loan) throw new Error("El préstamo no existe.");
    if (loan.status === "settled") {
      throw new Error("No se puede anular un pago de un préstamo ya renovado.");
    }
    const installment = devGet<DevInstallmentRow>(
      "select * from installments where id = ?",
      payment.installment_id,
    );
    if (!installment) throw new Error("La cuota no existe.");

    const newPaid = installment.paid_amount - payment.amount;
    const status =
      newPaid >= installment.amount ? "paid" : newPaid > 0 ? "partial" : "pending";

    devRun(
      "update installments set paid_amount = ?, status = ? where id = ?",
      newPaid,
      status,
      installment.id,
    );
    if (loan.status === "paid") {
      devRun("update loans set status = 'active', paid_at = null, updated_at = ? where id = ?", timestamp, loan.id);
    }
    devRun(
      `update payments set status = 'voided', voided_at = ?, voided_by = ?, void_reason = ?
       where id = ?`,
      timestamp,
      actor.id,
      reason.trim(),
      paymentId,
    );

    movement({
      type: "payment_void",
      direction: "out",
      amount: payment.amount,
      capital: payment.principal_portion,
      profit: payment.profit_portion,
      referenceType: "payment",
      referenceId: payment.id,
      description: `Anulación del pago ${payment.payment_code}: ${reason.trim()}`,
      actorId: actor.id,
    });

    audit(actor.id, "payment.voided", "payment", paymentId, {
      payment_code: payment.payment_code,
      amount: payment.amount,
      reason: reason.trim(),
    });
  });
}

export interface RenewLoanInput {
  loanId: string;
  newCapitalCents: number;
  firstDueDate: string;
  notes: string | null;
}

export function devRenewLoan(
  input: RenewLoanInput,
  actor: CurrentUser,
): { id: string; loan_number: string } {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const current = settings();
  const newId = randomUUID();
  const timestamp = nowISO();
  const year = timestamp.slice(0, 4);
  let loanNumber = "";

  devTransaction(() => {
    const old = devGet<DevLoanRow>("select * from loans where id = ?", input.loanId);
    if (!old) throw new Error("El préstamo no existe.");
    if (old.status === "settled") throw new Error("Este préstamo ya fue renovado.");
    if (old.status !== "active") throw new Error("Solo se pueden renovar préstamos activos.");
    if (devGet<DevRenewalRow>("select id from renewals where original_loan_id = ?", old.id)) {
      throw new Error("Ya existe una renovación para este préstamo.");
    }

    const paidInstallments = devGet<{ n: number }>(
      "select count(*) as n from installments where loan_id = ? and status = 'paid'",
      old.id,
    );
    if (Number(paidInstallments?.n ?? 0) < Number(current.renewal_min_paid_installments)) {
      throw new Error(
        `La renovación requiere al menos ${current.renewal_min_paid_installments} cuotas pagadas.`,
      );
    }

    const payments = devAllLoanPayments(old.id);
    const principalPaid = payments.reduce((sum, p) => sum + p.principal_portion, 0);
    const profitPaid = payments.reduce((sum, p) => sum + p.profit_portion, 0);
    const remainingPrincipal = old.capital - principalPaid;
    const remainingProfit = old.profit_amount - profitPaid;
    const balance = remainingPrincipal + remainingProfit;
    if (balance <= 0) throw new Error("El préstamo no tiene balance pendiente.");

    const renewal = calculateRenewal({
      newCapital: input.newCapitalCents,
      previousBalance: balance,
      contractRate: Number(current.contract_rate),
      profitRate: Number(current.profit_rate),
    });

    const math = calculateLoan({
      capital: input.newCapitalCents,
      contractRate: Number(current.contract_rate),
      profitRate: Number(current.profit_rate),
      installments: Number(current.default_installments),
      frequency: current.default_frequency,
      firstDueDate: input.firstDueDate,
    });

    loanNumber = nextLoanNumber(current.loan_prefix.toUpperCase(), year);
    devRun(
      `insert into loans (
        id, loan_number, client_id, collector_id, parent_loan_id, capital, contract_rate,
        profit_rate, contract_amount, profit_amount, total_debt, disbursed_amount,
        installment_amount, installments_count, frequency, start_date, first_due_date,
        status, notes, created_by, created_at, updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      newId,
      loanNumber,
      old.client_id,
      old.collector_id,
      old.id,
      math.capital,
      Number(current.contract_rate),
      Number(current.profit_rate),
      math.contract,
      math.profit,
      math.totalDebt,
      renewal.disbursed,
      math.baseInstallment,
      Number(current.default_installments),
      current.default_frequency,
      timestamp.slice(0, 10),
      input.firstDueDate,
      input.notes,
      actor.id,
      timestamp,
      timestamp,
    );

    for (const entry of math.schedule) {
      devRun(
        `insert into installments (id, loan_id, number, due_date, amount, paid_amount, status, created_at)
         values (?, ?, ?, ?, ?, 0, 'pending', ?)`,
        randomUUID(),
        newId,
        entry.number,
        entry.dueDate,
        entry.amount,
        timestamp,
      );
    }

    devRun(
      "update loans set status = 'settled', settled_at = ?, settled_balance = ?, updated_at = ? where id = ?",
      timestamp,
      balance,
      timestamp,
      old.id,
    );
    devRun(
      "update installments set status = 'settled' where loan_id = ? and status in ('pending', 'partial')",
      old.id,
    );

    devRun(
      `insert into renewals (id, original_loan_id, new_loan_id, previous_balance, new_capital,
        new_contract, new_profit, new_total, new_disbursement, notes, created_by, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      old.id,
      newId,
      balance,
      input.newCapitalCents,
      math.contract,
      math.profit,
      math.totalDebt,
      renewal.disbursed,
      input.notes,
      actor.id,
      timestamp,
    );

    movement({
      type: "renewal_settlement",
      direction: "none",
      amount: balance,
      capital: remainingPrincipal,
      profit: remainingProfit,
      referenceType: "loan",
      referenceId: old.id,
      description: `Saldos absorbidos por la renovación del préstamo ${old.loan_number}`,
      actorId: actor.id,
    });
    if (renewal.disbursed > 0) {
      movement({
        type: "disbursement",
        direction: "out",
        amount: renewal.disbursed,
        capital: renewal.disbursed,
        referenceType: "loan",
        referenceId: newId,
        description: `Desembolso de renovación ${loanNumber}`,
        actorId: actor.id,
      });
    }
    if (math.contract > 0) {
      movement({
        type: "contract_income",
        direction: "none",
        amount: math.contract,
        contract: math.contract,
        referenceType: "loan",
        referenceId: newId,
        description: `Contrato descontado de la renovación ${loanNumber}`,
        actorId: actor.id,
      });
    }

    audit(actor.id, "loan.renewed", "loan", newId, {
      original_loan_id: old.id,
      loan_number: loanNumber,
      previous_balance: balance,
      new_capital: input.newCapitalCents,
    });
  });

  return { id: newId, loan_number: loanNumber };
}

export function devCreateExpense(
  input: {
    expenseDate: string;
    category: string;
    description: string;
    amountCents: number;
    method: PaymentMethod;
  },
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const id = randomUUID();
  const timestamp = nowISO();
  devTransaction(() => {
    devRun(
      `insert into expenses (id, expense_date, category, description, amount, method, created_by, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.expenseDate,
      input.category,
      input.description,
      input.amountCents,
      input.method,
      actor.id,
      timestamp,
    );
    movement({
      type: "expense",
      direction: "out",
      amount: input.amountCents,
      referenceType: "expense",
      referenceId: id,
      description: `Gasto: ${input.description}`,
      actorId: actor.id,
    });
    audit(actor.id, "expense.created", "expense", id, {
      category: input.category,
      description: input.description,
      amount: input.amountCents,
    });
  });
}

export function devVoidExpense(expenseId: string, reason: string, actor: CurrentUser) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const timestamp = nowISO();
  devTransaction(() => {
    const expense = devGet<DevExpenseRow>("select * from expenses where id = ?", expenseId);
    if (!expense) throw new Error("El gasto no existe.");
    if (expense.voided_at) throw new Error("El gasto ya fue anulado.");

    devRun(
      "update expenses set voided_at = ?, voided_by = ?, void_reason = ? where id = ?",
      timestamp,
      actor.id,
      reason.trim(),
      expenseId,
    );
    movement({
      type: "adjustment",
      direction: "in",
      amount: expense.amount,
      referenceType: "expense",
      referenceId: expense.id,
      description: `Anulación de gasto: ${reason.trim()}`,
      actorId: actor.id,
    });
    audit(actor.id, "expense.voided", "expense", expenseId, {
      amount: expense.amount,
      reason: reason.trim(),
    });
  });
}

export function devRegisterIncome(
  input: {
    movementDate: string;
    type: "capital_injection" | "other_income";
    description: string;
    amountCents: number;
  },
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  devTransaction(() => {
    movement({
      type: input.type,
      direction: "in",
      amount: input.amountCents,
      description: input.description,
      actorId: actor.id,
      date: `${input.movementDate}T12:00:00.000Z`,
    });
    audit(actor.id, "income.created", "cash_movement", null, {
      type: input.type,
      amount: input.amountCents,
      description: input.description,
    });
  });
}

export interface UpdateSettingsInput {
  businessName: string;
  legalName: string | null;
  businessPhone: string | null;
  businessAddress: string | null;
  logoUrl?: string | null;
  currencyCode: string;
  currencySymbol: string;
  locale: string;
  timezone: string;
  contractRate: number;
  profitRate: number;
  installments: number;
  frequency: Frequency;
  renewalMin: number;
  receiptPrefix: string;
  loanPrefix: string;
  clientPrefix: string;
  receiptFooter: string;
}

export function devUpdateSettings(input: UpdateSettingsInput, actor: CurrentUser) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const current = settings();
  devRun(
    `update business_settings set business_name = ?, legal_name = ?, logo_url = ?,
      business_phone = ?, business_address = ?, currency_code = ?, currency_symbol = ?,
      locale = ?, timezone = ?, contract_rate = ?, profit_rate = ?, default_installments = ?,
      default_frequency = ?, renewal_min_paid_installments = ?, receipt_prefix = ?,
      loan_prefix = ?, client_prefix = ?, receipt_footer = ?, updated_at = ?
     where id = 1`,
    input.businessName,
    input.legalName,
    input.logoUrl === undefined ? current.logo_url : input.logoUrl,
    input.businessPhone,
    input.businessAddress,
    input.currencyCode.toUpperCase(),
    input.currencySymbol,
    input.locale,
    input.timezone,
    input.contractRate,
    input.profitRate,
    input.installments,
    input.frequency,
    input.renewalMin,
    input.receiptPrefix.toUpperCase(),
    input.loanPrefix.toUpperCase(),
    input.clientPrefix.toUpperCase(),
    input.receiptFooter,
    nowISO(),
  );
  audit(actor.id, "settings.updated", "business_settings", "1", {
    business_name: input.businessName,
  });
}

export function devCreateUser(
  input: {
    email: string;
    fullName: string;
    phone: string | null;
    role: "admin" | "collector";
    password: string;
  },
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  const email = input.email.toLowerCase();
  const existing = devGet<DevUserRow>("select id from users where lower(email) = ?", email);
  if (existing) throw new Error("Ya existe un usuario con ese correo.");
  const id = randomUUID();
  const timestamp = nowISO();
  devRun(
    `insert into users (id, email, full_name, phone, role_code, status, password_hash, created_at, updated_at)
     values (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
    id,
    email,
    input.fullName,
    input.phone,
    input.role,
    hashPassword(input.password),
    timestamp,
    timestamp,
  );
  audit(actor.id, "user.created", "user", id, { email, role: input.role });
  return id;
}

export function devUpdateUser(
  id: string,
  input: {
    fullName: string;
    phone: string | null;
    role: "admin" | "collector";
    status: "active" | "inactive";
  },
  actor: CurrentUser,
) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  devRun(
    `update users set full_name = ?, phone = ?, role_code = ?, status = ?, updated_at = ?
     where id = ?`,
    input.fullName,
    input.phone,
    input.role,
    input.status,
    nowISO(),
    id,
  );
  audit(actor.id, "user.updated", "user", id, {
    role: input.role,
    status: input.status,
  });
}

export function devResetUserPassword(id: string, password: string, actor: CurrentUser) {
  if (actor.role !== "admin") throw new Error("No autorizado.");
  devRun(
    "update users set password_hash = ?, updated_at = ? where id = ?",
    hashPassword(password),
    nowISO(),
    id,
  );
  audit(actor.id, "user.password_reset", "user", id, {});
}

export function devUpdateOwnProfile(userId: string, fullName: string, phone: string | null) {
  devRun(
    "update users set full_name = ?, phone = ?, updated_at = ? where id = ?",
    fullName,
    phone,
    nowISO(),
    userId,
  );
}

export function devChangeOwnPassword(userId: string, password: string) {
  devRun(
    "update users set password_hash = ?, updated_at = ? where id = ?",
    hashPassword(password),
    nowISO(),
    userId,
  );
}

export function devCountActiveAdmins(exceptId?: string): number {
  const row = devGet<{ n: number }>(
    `select count(*) as n from users where role_code = 'admin' and status = 'active'
     ${exceptId ? "and id <> ?" : ""}`,
    ...(exceptId ? [exceptId] : []),
  );
  return Number(row?.n ?? 0);
}
