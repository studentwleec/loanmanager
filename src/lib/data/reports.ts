import "server-only";

import { startOfMonthISO, todayISO } from "@/lib/finance/dates";
import { isDevSqlite } from "@/lib/dev/mode";
import { devGetReportsData } from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LoanView } from "@/lib/types";

export interface PaymentReportRow {
  period: string;
  payments_count: number;
  total: number;
  capital: number;
  profit: number;
}

export interface ExpenseReportRow {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  method: string;
  created_by_name: string | null;
  is_voided: boolean;
  void_reason: string | null;
}

export interface CollectorReportRow {
  collector_id: string;
  collector_name: string;
  payments_count: number;
  collected: number;
  profit: number;
  active_loans: number;
  pending_balance: number;
}

export interface ReportsData {
  from: string;
  to: string;
  group: "day" | "week" | "month";
  payments: PaymentReportRow[];
  pnl: {
    payments_collected: number;
    disbursements: number;
    capital_recovered: number;
    profit_earned: number;
    contract_income: number;
    expenses: number;
    other_income: number;
    capital_injections: number;
    cash_in: number;
    cash_out: number;
    net_cash: number;
    net_income: number;
  };
  collectors: CollectorReportRow[];
  expenses: ExpenseReportRow[];
  loans: {
    active: number;
    paid: number;
    settled: number;
    total: number;
    pendingBalance: number;
    capitalActive: number;
  };
  renewalsCount: number;
  totals: {
    payments: number;
    capital: number;
    profit: number;
    expenses: number;
    collected: number;
  };
}

export async function getReportsData(params: {
  from?: string;
  to?: string;
  group?: string;
}): Promise<ReportsData> {
  if (isDevSqlite()) return devGetReportsData(params);
  const supabase = await createSupabaseServerClient();
  const today = todayISO();
  const from = params.from || startOfMonthISO(today);
  const to = params.to || today;
  const group =
    params.group === "week" || params.group === "month" ? params.group : "day";

  const [paymentsResult, pnlResult, collectorsResult, expensesResult, loansResult, renewalsResult] =
    await Promise.all([
      supabase.rpc("report_payments", { p_from: from, p_to: to, p_group: group }),
      supabase.rpc("report_pnl", { p_from: from, p_to: to }),
      supabase.rpc("report_collectors", { p_from: from, p_to: to }),
      supabase.rpc("report_expenses", { p_from: from, p_to: to }),
      supabase
        .from("v_loans")
        .select("status, balance, capital")
        .neq("status", "cancelled"),
      supabase
        .from("renewals")
        .select("id", { count: "exact", head: true })
        .gte("created_at", `${from}T00:00:00`)
        .lte("created_at", `${to}T23:59:59`),
    ]);

  if (paymentsResult.error) throw new Error(paymentsResult.error.message);
  if (pnlResult.error) throw new Error(pnlResult.error.message);
  if (collectorsResult.error) throw new Error(collectorsResult.error.message);
  if (expensesResult.error) throw new Error(expensesResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);

  const payments = (paymentsResult.data ?? []) as PaymentReportRow[];
  const expenses = (expensesResult.data ?? []) as ExpenseReportRow[];
  const loans = (loansResult.data ?? []) as Pick<LoanView, "status" | "balance" | "capital">[];

  const activeLoans = loans.filter((loan) => loan.status === "active");

  return {
    from,
    to,
    group,
    payments,
    pnl: pnlResult.data as unknown as ReportsData["pnl"],
    collectors: (collectorsResult.data ?? []) as CollectorReportRow[],
    expenses,
    loans: {
      active: activeLoans.length,
      paid: loans.filter((loan) => loan.status === "paid").length,
      settled: loans.filter((loan) => loan.status === "settled").length,
      total: loans.length,
      pendingBalance: activeLoans.reduce((sum, loan) => sum + Number(loan.balance), 0),
      capitalActive: activeLoans.reduce((sum, loan) => sum + Number(loan.capital), 0),
    },
    renewalsCount: renewalsResult.count ?? 0,
    totals: {
      payments: payments.reduce((sum, row) => sum + Number(row.payments_count), 0),
      capital: payments.reduce((sum, row) => sum + Number(row.capital), 0),
      profit: payments.reduce((sum, row) => sum + Number(row.profit), 0),
      expenses: expenses
        .filter((row) => !row.is_voided)
        .reduce((sum, row) => sum + Number(row.amount), 0),
      collected: payments.reduce((sum, row) => sum + Number(row.total), 0),
    },
  };
}
