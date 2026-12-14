import "server-only";

import { PAGE_SIZE } from "@/lib/constants";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devGetClientDetail,
  devGetClientOptions,
  devListClients,
} from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Client,
  InstallmentView,
  LoanView,
  PaymentView,
} from "@/lib/types";

export interface ClientListItem extends Client {
  collector_name: string | null;
  active_loans: number;
  total_debt: number;
  balance: number;
}

export interface ClientListResult {
  rows: ClientListItem[];
  total: number;
  page: number;
  pageCount: number;
}

function sanitizeSearch(value: string | undefined): string {
  return (value ?? "").replace(/[^\p{L}\p{N}\s@._-]/gu, "").trim();
}

export async function listClients(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  page?: number;
}): Promise<ClientListResult> {
  if (isDevSqlite()) return devListClients(params);
  const supabase = await createSupabaseServerClient();
  const page = Math.max(1, params.page ?? 1);
  const search = sanitizeSearch(params.search);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("clients")
    .select(
      "*, users!clients_collector_id_fkey ( full_name ), loans ( status, total_debt, payments ( amount, status ) )",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (params.status === "active" || params.status === "inactive") {
    query = query.eq("status", params.status);
  }
  if (params.collectorId) {
    query = query.eq("collector_id", params.collectorId);
  }
  if (search) {
    query = query.or(
      `full_name.ilike.%${search}%,phone.ilike.%${search}%,code.ilike.%${search}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []).map((row) => {
    const collector = row.users as unknown as { full_name: string } | { full_name: string }[] | null;
    const loans = (row.loans ?? []) as unknown as {
      status: string;
      total_debt: number;
      payments: { amount: number; status: string }[] | null;
    }[];

    const active = loans.filter((loan) => loan.status === "active");
    const totalDebt = active.reduce((sum, loan) => sum + Number(loan.total_debt), 0);
    const paid = active.reduce(
      (sum, loan) =>
        sum +
        (loan.payments ?? [])
          .filter((payment) => payment.status === "active")
          .reduce((acc, payment) => acc + Number(payment.amount), 0),
      0,
    );

    return {
      ...(row as unknown as Client),
      collector_name: Array.isArray(collector)
        ? (collector[0]?.full_name ?? null)
        : (collector?.full_name ?? null),
      active_loans: active.length,
      total_debt: totalDebt,
      balance: Math.max(totalDebt - paid, 0),
    };
  });

  const total = count ?? rows.length;

  return {
    rows,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export interface ClientDetail {
  client: Client & { collector_name: string | null };
  loans: LoanView[];
  installments: InstallmentView[];
  payments: PaymentView[];
  totals: {
    totalDebt: number;
    paid: number;
    balance: number;
    activeLoans: number;
    completedLoans: number;
  };
}

export async function getClientDetail(id: string): Promise<ClientDetail | null> {
  if (isDevSqlite()) return devGetClientDetail(id);
  const supabase = await createSupabaseServerClient();

  const { data: client, error } = await supabase
    .from("clients")
    .select("*, users!clients_collector_id_fkey ( full_name )")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!client) return null;

  const [loansResult, installmentsResult, paymentsResult] = await Promise.all([
    supabase
      .from("v_loans")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("v_installments")
      .select("*")
      .eq("client_id", id)
      .order("due_date", { ascending: false })
      .limit(60),
    supabase
      .from("v_payments")
      .select("*")
      .eq("client_id", id)
      .order("paid_at", { ascending: false })
      .limit(60),
  ]);

  const loans = (loansResult.data ?? []) as LoanView[];
  const active = loans.filter((loan) => loan.status === "active");
  // Solo los préstamos vigentes representan deuda actual: los renovados
  // trasladan su saldo al préstamo nuevo y los cancelados no cuentan.
  const relevant = loans.filter(
    (loan) => loan.status === "active" || loan.status === "paid",
  );
  const totalDebt = relevant.reduce((sum, loan) => sum + Number(loan.total_debt), 0);
  const paid = relevant.reduce((sum, loan) => sum + Number(loan.paid_amount ?? 0), 0);
  const balance = relevant.reduce((sum, loan) => sum + Number(loan.balance ?? 0), 0);

  const collector = client.users as unknown as
    | { full_name: string }
    | { full_name: string }[]
    | null;

  return {
    client: {
      ...(client as unknown as Client),
      collector_name: Array.isArray(collector)
        ? (collector[0]?.full_name ?? null)
        : (collector?.full_name ?? null),
    },
    loans,
    installments: (installmentsResult.data ?? []) as InstallmentView[],
    payments: (paymentsResult.data ?? []) as PaymentView[],
    totals: {
      totalDebt,
      paid,
      balance: Math.max(balance, 0),
      activeLoans: active.length,
      completedLoans: loans.filter((loan) => loan.status === "paid" || loan.status === "settled")
        .length,
    },
  };
}

export async function getClientOptions(): Promise<
  { id: string; code: string; full_name: string; phone: string; collector_id: string | null }[]
> {
  if (isDevSqlite()) return devGetClientOptions();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, code, full_name, phone, collector_id")
    .eq("status", "active")
    .order("full_name")
    .limit(500);

  if (error) throw new Error(error.message);
  return (data ?? []) as {
    id: string;
    code: string;
    full_name: string;
    phone: string;
    collector_id: string | null;
  }[];
}
