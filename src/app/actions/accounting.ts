"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devCreateExpense,
  devRegisterIncome,
  devVoidExpense,
} from "@/lib/dev/write";
import { isISODate, todayISO } from "@/lib/finance/dates";
import { fromCents, parseMoneyInput } from "@/lib/finance/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

const methods = ["cash", "transfer", "card", "other"] as const;

export async function createExpenseAction(formData: FormData) {
  const admin = await requireAdmin();

  const date = clean(formData.get("expense_date")) || todayISO();
  const category = clean(formData.get("category"));
  const description = clean(formData.get("description"));
  const amountCents = parseMoneyInput(clean(formData.get("amount")));
  const method = clean(formData.get("method")) || "cash";

  if (!isISODate(date)) fail("/contabilidad", "La fecha del gasto no es válida.");
  if (!category) fail("/contabilidad", "Selecciona una categoría.");
  if (description.length < 3) fail("/contabilidad", "La descripción es obligatoria.");
  if (amountCents === null || amountCents <= 0) {
    fail("/contabilidad", "El monto del gasto debe ser mayor que cero.");
  }
  if (!methods.includes(method as (typeof methods)[number])) {
    fail("/contabilidad", "Método de pago inválido.");
  }

  if (isDevSqlite()) {
    try {
      devCreateExpense(
        {
          expenseDate: date,
          category,
          description,
          amountCents,
          method: method as "cash" | "transfer" | "card" | "other",
        },
        admin,
      );
    } catch (cause) {
      fail("/contabilidad", cause instanceof Error ? cause.message : "No se pudo registrar el gasto.");
    }
    revalidatePath("/contabilidad");
    revalidatePath("/dashboard");
    redirect(`/contabilidad?message=${encodeURIComponent("Gasto registrado.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_expense", {
    p_expense_date: date,
    p_category: category,
    p_description: description,
    p_amount: fromCents(amountCents),
    p_method: method,
  });

  if (error) fail("/contabilidad", error.message);

  revalidatePath("/contabilidad");
  revalidatePath("/dashboard");
  redirect(`/contabilidad?message=${encodeURIComponent("Gasto registrado.")}`);
}

export async function voidExpenseAction(formData: FormData) {
  const admin = await requireAdmin();

  const id = clean(formData.get("expense_id"));
  const reason = clean(formData.get("reason"));

  if (!z.string().uuid().safeParse(id).success) {
    fail("/contabilidad", "Gasto inválido.");
  }
  if (reason.length < 5) {
    fail("/contabilidad", "Indica un motivo de anulación de al menos 5 caracteres.");
  }

  if (isDevSqlite()) {
    try {
      devVoidExpense(id, reason, admin);
    } catch (cause) {
      fail("/contabilidad", cause instanceof Error ? cause.message : "No se pudo anular el gasto.");
    }
    revalidatePath("/contabilidad");
    revalidatePath("/dashboard");
    redirect(`/contabilidad?message=${encodeURIComponent("Gasto anulado.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("void_expense", {
    p_expense_id: id,
    p_reason: reason,
  });

  if (error) fail("/contabilidad", error.message);

  revalidatePath("/contabilidad");
  revalidatePath("/dashboard");
  redirect(`/contabilidad?message=${encodeURIComponent("Gasto anulado.")}`);
}

export async function registerIncomeAction(formData: FormData) {
  const admin = await requireAdmin();

  const date = clean(formData.get("movement_date")) || todayISO();
  const type = clean(formData.get("type"));
  const description = clean(formData.get("description"));
  const amountCents = parseMoneyInput(clean(formData.get("amount")));

  if (!isISODate(date)) fail("/contabilidad", "La fecha no es válida.");
  if (!["capital_injection", "other_income"].includes(type)) {
    fail("/contabilidad", "Tipo de ingreso inválido.");
  }
  if (description.length < 3) fail("/contabilidad", "La descripción es obligatoria.");
  if (amountCents === null || amountCents <= 0) {
    fail("/contabilidad", "El monto debe ser mayor que cero.");
  }

  if (isDevSqlite()) {
    try {
      devRegisterIncome(
        {
          movementDate: date,
          type: type as "capital_injection" | "other_income",
          description,
          amountCents,
        },
        admin,
      );
    } catch (cause) {
      fail("/contabilidad", cause instanceof Error ? cause.message : "No se pudo registrar el ingreso.");
    }
    revalidatePath("/contabilidad");
    revalidatePath("/dashboard");
    redirect(`/contabilidad?message=${encodeURIComponent("Ingreso registrado.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("register_income", {
    p_movement_date: date,
    p_type: type,
    p_description: description,
    p_amount: fromCents(amountCents),
  });

  if (error) fail("/contabilidad", error.message);

  revalidatePath("/contabilidad");
  revalidatePath("/dashboard");
  redirect(`/contabilidad?message=${encodeURIComponent("Ingreso registrado.")}`);
}
