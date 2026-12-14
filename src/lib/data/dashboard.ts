import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevSqlite } from "@/lib/dev/mode";
import { devGetDashboardData } from "@/lib/dev/read";
import type {
  DailyCollection,
  DashboardMetrics,
  InstallmentView,
  PaymentView,
  SeriesPoint,
} from "@/lib/types";

export interface DashboardData {
  metrics: DashboardMetrics;
  series: SeriesPoint[];
  daily: DailyCollection[];
  recentPayments: PaymentView[];
  upcoming: InstallmentView[];
  overdue: InstallmentView[];
}

const EMPTY_METRICS: DashboardMetrics = {
  cash_balance: 0,
  capital_outstanding: 0,
  capital_disbursed: 0,
  capital_recovered: 0,
  profit_projected: 0,
  profit_collected: 0,
  contract_income: 0,
  pending_money: 0,
  active_loans: 0,
  total_clients: 0,
  pending_installments: 0,
  overdue_installments: 0,
  overdue_amount: 0,
  due_today_amount: 0,
  due_today_count: 0,
  collected_today: 0,
  collected_month: 0,
  renewals_available: 0,
  expenses_month: 0,
};

export async function getDashboardData(): Promise<DashboardData> {
  if (isDevSqlite()) return devGetDashboardData();
  const supabase = await createSupabaseServerClient();

  const [metricsResult, seriesResult, dailyResult, paymentsResult, upcomingResult, overdueResult] =
    await Promise.all([
      supabase.rpc("dashboard_metrics"),
      supabase.rpc("dashboard_series", { p_weeks: 8 }),
      supabase.rpc("collections_by_day", { p_days: 7 }),
      supabase
        .from("v_payments")
        .select("*")
        .eq("status", "active")
        .order("paid_at", { ascending: false })
        .limit(6),
      supabase
        .from("v_installments")
        .select("*")
        .in("effective_status", ["pending", "partial", "late"])
        .order("due_date", { ascending: true })
        .limit(7),
      supabase
        .from("v_installments")
        .select("*")
        .eq("effective_status", "late")
        .order("due_date", { ascending: true })
        .limit(5),
    ]);

  if (metricsResult.error) throw new Error(metricsResult.error.message);
  if (seriesResult.error) throw new Error(seriesResult.error.message);
  if (dailyResult.error) throw new Error(dailyResult.error.message);

  return {
    metrics: { ...EMPTY_METRICS, ...(metricsResult.data as DashboardMetrics) },
    series: (seriesResult.data ?? []) as SeriesPoint[],
    daily: (dailyResult.data ?? []) as DailyCollection[],
    recentPayments: (paymentsResult.data ?? []) as PaymentView[],
    upcoming: (upcomingResult.data ?? []) as InstallmentView[],
    overdue: (overdueResult.data ?? []) as InstallmentView[],
  };
}
