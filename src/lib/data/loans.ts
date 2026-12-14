import "server-only";

import { PAGE_SIZE } from "@/lib/constants";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devGetLoanDetail,
  devGetRenewalCandidate,
  devListInstallmentOptions,
  devListLoans,
  devListOpenLoanOptions,
} from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  InstallmentView,
  LoanView,
  PaymentView,
  RenewalView,
} from "@/lib/types";

export interface LoanListResult {
  rows: LoanView[];
  total: number;
  page: number;
  pageCount: number;
}

function sanitizeSearch(value: string | undefined): string {
  return (value ?? "").replace(/[^\p{L}\p{N}\s@._-]/gu, "").trim();
}

export async function listLoans(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  clientId?: string;
  page?: number;
  pageSize?: number;
}): Promise<LoanListResult> {
  if (isDevSqlite()) return devListLoans(params);
  const supabase = await createSupabaseServerClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = params.pageSize ?? PAGE_SIZE;
  const search = sanitizeSearch(params.search);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("v_loans")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (params.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }
  if (params.collectorId) {
    query = query.eq("collector_id", params.collectorId);
  }
  if (params.clientId) {
    query = query.eq("client_id", params.clientId);
  }
  if (search) {
    query = query.or(
      `loan_number.ilike.%${search}%,client_name.ilike.%${search}%,client_phone.ilike.%${search}%,client_code.ilike.%${search}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const total = count ?? 0;
  return {
    rows: (data ?? []) as LoanView[],
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export interface LoanDetail {
  loan: LoanView;
  installments: InstallmentView[];
  payments: PaymentView[];
  renewal: RenewalView | null;
  parentLoanNumber: string | null;
}

export async function getLoanDetail(id: string): Promise<LoanDetail | null> {
  if (isDevSqlite()) return devGetLoanDetail(id);
  const supabase = await createSupabaseServerClient();

  const { data: loan, error } = await supabase
    .from("v_loans")
    .select("*")
    .eq("id", id)
    .maybeSingle<LoanView>();

  if (error) throw new Error(error.message);
  if (!loan) return null;

  const [installmentsResult, paymentsResult, renewalResult, parentResult] =
    await Promise.all([
      supabase
        .from("v_installments")
        .select("*")
        .eq("loan_id", id)
        .order("number", { ascending: true }),
      supabase
        .from("v_payments")
        .select("*")
        .eq("loan_id", id)
        .order("paid_at", { ascending: false }),
      supabase
        .from("v_renewals")
        .select("*")
        .eq("original_loan_id", id)
        .maybeSingle<RenewalView>(),
      loan.parent_loan_id
        ? supabase
            .from("loans")
            .select("loan_number")
            .eq("id", loan.parent_loan_id)
            .maybeSingle<{ loan_number: string }>()
        : Promise.resolve({ data: null }),
    ]);

  return {
    loan,
    installments: (installmentsResult.data ?? []) as InstallmentView[],
    payments: (paymentsResult.data ?? []) as PaymentView[],
    renewal: renewalResult.data ?? null,
    parentLoanNumber: (parentResult.data as { loan_number: string } | null)?.loan_number ?? null,
  };
}

export interface LoanOption {
  id: string;
  loan_number: string;
  client_name: string;
  client_id: string;
  balance: number;
  installment_amount: number;
}

export async function listOpenLoanOptions(search?: string): Promise<LoanOption[]> {
  if (isDevSqlite()) return devListOpenLoanOptions(search);
  const supabase = await createSupabaseServerClient();
  const term = sanitizeSearch(search);

  let query = supabase
    .from("v_loans")
    .select("id, loan_number, client_name, client_id, balance, installment_amount")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(200);

  if (term) {
    query = query.or(
      `loan_number.ilike.%${term}%,client_name.ilike.%${term}%,client_phone.ilike.%${term}%`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as LoanOption[];
}

export interface InstallmentOption {
  id: string;
  number: number;
  due_date: string;
  amount: number;
  paid_amount: number;
  balance: number;
  effective_status: string;
}

export async function listInstallmentOptions(loanId: string): Promise<InstallmentOption[]> {
  if (isDevSqlite()) return devListInstallmentOptions(loanId);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_installments")
    .select("id, number, due_date, amount, paid_amount, balance, effective_status")
    .eq("loan_id", loanId)
    .order("number");

  if (error) throw new Error(error.message);
  return (data ?? []) as InstallmentOption[];
}

export interface RenewalCandidate {
  loan: LoanView;
  settings: {
    contract_rate: number;
    profit_rate: number;
    default_installments: number;
    renewal_min_paid_installments: number;
  };
  alreadyRenewed: boolean;
}

export async function getRenewalCandidate(id: string): Promise<RenewalCandidate | null> {
  if (isDevSqlite()) return devGetRenewalCandidate(id);
  const supabase = await createSupabaseServerClient();
  const [loanResult, settingsResult] = await Promise.all([
    supabase.from("v_loans").select("*").eq("id", id).maybeSingle<LoanView>(),
    supabase
      .from("business_settings")
      .select("contract_rate, profit_rate, default_installments, renewal_min_paid_installments")
      .eq("id", 1)
      .maybeSingle<{
        contract_rate: number;
        profit_rate: number;
        default_installments: number;
        renewal_min_paid_installments: number;
      }>(),
  ]);

  if (loanResult.error) throw new Error(loanResult.error.message);
  if (!loanResult.data) return null;

  return {
    loan: loanResult.data,
    settings: settingsResult.data ?? {
      contract_rate: 0.1,
      profit_rate: 0.3,
      default_installments: 10,
      renewal_min_paid_installments: 8,
    },
    alreadyRenewed: Boolean(loanResult.data.is_renewed),
  };
}
