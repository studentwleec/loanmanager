"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import { devCreateLoan } from "@/lib/dev/write";
import { isISODate } from "@/lib/finance/dates";
import { fromCents, parseMoneyInput, percentToRate } from "@/lib/finance/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

const frequencies = ["weekly", "biweekly", "monthly"] as const;

export async function createLoanAction(formData: FormData) {
  const admin = await requireAdmin();

  const clientId = clean(formData.get("client_id"));
  const capitalCents = parseMoneyInput(clean(formData.get("capital")));
  const contractRate = percentToRate(clean(formData.get("contract_rate")));
  const profitRate = percentToRate(clean(formData.get("profit_rate")));
  const installments = Number(clean(formData.get("installments")));
  const frequency = clean(formData.get("frequency"));
  const startDate = clean(formData.get("start_date"));
  const firstDueDate = clean(formData.get("first_due_date"));
  const collectorId = clean(formData.get("collector_id"));
  const notes = clean(formData.get("notes"));

  const base = "/prestamos/nuevo";

  if (!z.string().uuid().safeParse(clientId).success) {
    fail(base, "Selecciona un cliente válido.");
  }
  if (capitalCents === null || capitalCents <= 0) {
    fail(base, "El capital debe ser un monto mayor que cero.");
  }
  if (contractRate === null) {
    fail(base, "El porcentaje de contrato no es válido.");
  }
  if (profitRate === null) {
    fail(base, "El porcentaje de ganancia no es válido.");
  }
  if (!Number.isInteger(installments) || installments < 1 || installments > 60) {
    fail(base, "El número de cuotas debe estar entre 1 y 60.");
  }
  if (!frequencies.includes(frequency as (typeof frequencies)[number])) {
    fail(base, "Selecciona una frecuencia válida.");
  }
  if (!isISODate(startDate) || !isISODate(firstDueDate)) {
    fail(base, "Las fechas no son válidas.");
  }
  if (firstDueDate < startDate) {
    fail(base, "La primera cuota no puede vencer antes de la fecha de entrega.");
  }
  if (collectorId && !z.string().uuid().safeParse(collectorId).success) {
    fail(base, "El cobrador seleccionado no es válido.");
  }

  if (isDevSqlite()) {
    let created: { id: string; loan_number: string };
    try {
      created = devCreateLoan(
        {
          clientId,
          capitalCents,
          contractRate,
          profitRate,
          installments,
          frequency: frequency as "weekly" | "biweekly" | "monthly",
          startDate,
          firstDueDate,
          collectorId: collectorId || null,
          notes: notes || null,
        },
        admin,
      );
    } catch (cause) {
      fail(base, cause instanceof Error ? cause.message : "No se pudo crear el préstamo.");
    }
    revalidatePath("/prestamos");
    revalidatePath("/dashboard");
    revalidatePath("/contabilidad");
    redirect(
      `/prestamos/${created.id}?message=${encodeURIComponent(
        `Préstamo ${created.loan_number} creado correctamente.`,
      )}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .rpc("create_loan", {
      p_client_id: clientId,
      p_capital: fromCents(capitalCents),
      p_start_date: startDate,
      p_first_due_date: firstDueDate,
      p_contract_rate: contractRate,
      p_profit_rate: profitRate,
      p_installments: installments,
      p_frequency: frequency,
      p_collector_id: collectorId || null,
      p_notes: notes || null,
    })
    .single<{ id: string; loan_number: string }>();

  if (error) {
    fail(base, error.message);
  }

  revalidatePath("/prestamos");
  revalidatePath("/dashboard");
  revalidatePath("/contabilidad");
  redirect(
    `/prestamos/${data.id}?message=${encodeURIComponent(
      `Préstamo ${data.loan_number} creado correctamente.`,
    )}`,
  );
}
