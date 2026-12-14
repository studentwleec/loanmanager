import "server-only";

import { PAGE_SIZE } from "@/lib/constants";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devGetPayment,
  devListCollectorPayments,
  devListDueInstallments,
  devListPayments,
} from "@/lib/dev/read";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { InstallmentView, PaymentView } from "@/lib/types";

export interface PaymentListResult {
  rows: PaymentView[];
  total: number;
  page: number;
  pageCount: number;
  totals: { amount: number; capital: number; profit: number };
}

function sanitizeSearch(value: string | undefined): string {
  return (value ?? "").replace(/[^\p{L}\p{N}\s@._-]/gu, "").trim();
}

export async function listPayments(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  from?: string;
  to?: string;
  page?: number;
}): Promise<PaymentListResult> {
  if (isDevSqlite()) return devListPayments(params);
  const supabase = await createSupabaseServerClient();
  const page = Math.max(1, params.page ?? 1);
  const search = sanitizeSearch(params.search);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("v_payments")
    .select("*", { count: "exact" })
    .order("paid_at", { ascending: false })
    .range(from, to);

  if (params.status === "active" || params.status === "voided") {
    query = query.eq("status", params.status);
  }
  if (params.collectorId) {
    query = query.eq("collector_id", params.collectorId);
  }
  if (params.from) query = query.gte("paid_at", `${params.from}T00:00:00`);
  if (params.to) query = query.lte("paid_at", `${params.to}T23:59:59`);
  if (search) {
    query = query.or(
      `payment_code.ilike.%${search}%,client_name.ilike.%${search}%,loan_number.ilike.%${search}%`,
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as PaymentView[];
  const active = rows.filter((row) => row.status === "active");

  return {
    rows,
    total: count ?? 0,
    page,
    pageCount: Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE)),
    totals: {
      amount: active.reduce((sum, row) => sum + Number(row.amount), 0),
      capital: active.reduce((sum, row) => sum + Number(row.principal_portion), 0),
      profit: active.reduce((sum, row) => sum + Number(row.profit_portion), 0),
    },
  };
}

export async function getPayment(id: string): Promise<PaymentView | null> {
  if (isDevSqlite()) return devGetPayment(id);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_payments")
    .select("*")
    .eq("id", id)
    .maybeSingle<PaymentView>();

  if (error) throw new Error(error.message);
  return data ?? null;
}

export async function listCollectorPayments(collectorId: string, limit = 30) {
  if (isDevSqlite()) return devListCollectorPayments(collectorId, limit);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_payments")
    .select("*")
    .eq("collector_id", collectorId)
    .order("paid_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as PaymentView[];
}

export async function listDueInstallments(today: string, limit = 15) {
  if (isDevSqlite()) return devListDueInstallments(today, limit);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_installments")
    .select("*")
    .in("effective_status", ["pending", "partial", "late"])
    .lte("due_date", today)
    .order("due_date", { ascending: true })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as InstallmentView[];
}
