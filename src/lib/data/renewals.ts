import "server-only";

import { PAGE_SIZE } from "@/lib/constants";
import { isDevSqlite } from "@/lib/dev/mode";
import { devListRenewalEligibleLoans, devListRenewals } from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RenewalView } from "@/lib/types";

export interface RenewalListResult {
  rows: RenewalView[];
  total: number;
  page: number;
  pageCount: number;
}

export async function listRenewals(params: {
  search?: string;
  page?: number;
}): Promise<RenewalListResult> {
  if (isDevSqlite()) return devListRenewals(params);
  const supabase = await createSupabaseServerClient();
  const page = Math.max(1, params.page ?? 1);
  const search = (params.search ?? "").replace(/[^\p{L}\p{N}\s@._-]/gu, "").trim();
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("v_renewals")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.or(
      `client_name.ilike.%${search}%,original_loan_number.ilike.%${search}%,new_loan_number.ilike.%${search}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    rows: (data ?? []) as RenewalView[],
    total: count ?? 0,
    page,
    pageCount: Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE)),
  };
}

export interface RenewalEligibleLoan {
  id: string;
  loan_number: string;
  client_id: string;
  client_name: string;
  client_code: string;
  capital: number;
  balance: number;
  paid_installments: number;
  paid_amount: number;
  total_debt: number;
  collector_name: string | null;
}

export async function listRenewalEligibleLoans(): Promise<RenewalEligibleLoan[]> {
  if (isDevSqlite()) return devListRenewalEligibleLoans();
  const supabase = await createSupabaseServerClient();
  const [settingsResult, loansResult] = await Promise.all([
    supabase
      .from("business_settings")
      .select("renewal_min_paid_installments")
      .eq("id", 1)
      .maybeSingle<{ renewal_min_paid_installments: number }>(),
    supabase
      .from("v_loans")
      .select(
        "id, loan_number, client_id, client_name, client_code, capital, balance, paid_installments, paid_amount, total_debt, collector_name, status, is_renewed",
      )
      .eq("status", "active")
      .eq("is_renewed", false)
      .order("paid_installments", { ascending: false }),
  ]);

  if (loansResult.error) throw new Error(loansResult.error.message);

  const minimum = settingsResult.data?.renewal_min_paid_installments ?? 8;

  return ((loansResult.data ?? []) as unknown as RenewalEligibleLoan[]).filter(
    (loan) => Number(loan.paid_installments) >= minimum && Number(loan.balance) > 0,
  );
}
