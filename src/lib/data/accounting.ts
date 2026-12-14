import "server-only";

import { startOfMonthISO, todayISO } from "@/lib/finance/dates";
import { isDevSqlite } from "@/lib/dev/mode";
import { devGetAccountingData } from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ExpenseReportRow } from "@/lib/data/reports";
import type { CashMovement } from "@/lib/types";

export interface PnlSummary {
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
}

export interface AccountingData {
  from: string;
  to: string;
  pnl: PnlSummary;
  movements: CashMovement[];
  expenses: ExpenseReportRow[];
  movementTotal: number;
}

export async function getAccountingData(params: {
  from?: string;
  to?: string;
  type?: string;
  page?: number;
}): Promise<AccountingData> {
  if (isDevSqlite()) return devGetAccountingData(params);
  const supabase = await createSupabaseServerClient();
  const today = todayISO();
  const from = params.from || startOfMonthISO(today);
  const to = params.to || today;
  const page = Math.max(1, params.page ?? 1);
  const pageSize = 20;
  const offset = (page - 1) * pageSize;

  const pnlResult = await supabase.rpc("report_pnl", { p_from: from, p_to: to });
  if (pnlResult.error) throw new Error(pnlResult.error.message);

  let movementQuery = supabase
    .from("v_cash_movements")
    .select("*", { count: "exact" })
    .gte("movement_date", `${from}T00:00:00`)
    .lte("movement_date", `${to}T23:59:59`)
    .order("movement_date", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (params.type && params.type !== "all") {
    movementQuery = movementQuery.eq("type", params.type);
  }

  const [movementsResult, expensesResult] = await Promise.all([
    movementQuery,
    supabase.rpc("report_expenses", { p_from: from, p_to: to }),
  ]);

  if (movementsResult.error) throw new Error(movementsResult.error.message);
  if (expensesResult.error) throw new Error(expensesResult.error.message);

  return {
    from,
    to,
    pnl: pnlResult.data as unknown as PnlSummary,
    movements: (movementsResult.data ?? []) as CashMovement[],
    expenses: (expensesResult.data ?? []) as ExpenseReportRow[],
    movementTotal: movementsResult.count ?? 0,
  };
}
