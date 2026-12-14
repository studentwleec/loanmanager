"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import { devRenewLoan } from "@/lib/dev/write";
import { isISODate } from "@/lib/finance/dates";
import { fromCents, parseMoneyInput } from "@/lib/finance/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function renewLoanAction(formData: FormData) {
  const admin = await requireAdmin();

  const loanId = clean(formData.get("loan_id"));
  const capitalCents = parseMoneyInput(clean(formData.get("new_capital")));
  const firstDueDate = clean(formData.get("first_due_date"));
  const notes = clean(formData.get("notes"));
  const backTo = `/prestamos/${loanId}/renovar`;

  if (!z.string().uuid().safeParse(loanId).success) {
    fail("/renovaciones", "Préstamo inválido.");
  }
  if (capitalCents === null || capitalCents <= 0) {
    fail(backTo, "El nuevo capital debe ser mayor que cero.");
  }
  if (!isISODate(firstDueDate)) {
    fail(backTo, "La primera fecha de pago no es válida.");
  }

  if (isDevSqlite()) {
    let created: { id: string; loan_number: string };
    try {
      created = devRenewLoan(
        {
          loanId,
          newCapitalCents: capitalCents,
          firstDueDate,
          notes: notes || null,
        },
        admin,
      );
    } catch (cause) {
      fail(backTo, cause instanceof Error ? cause.message : "No se pudo renovar el préstamo.");
    }
    revalidatePath("/dashboard");
    revalidatePath("/prestamos");
    revalidatePath("/renovaciones");
    revalidatePath("/contabilidad");
    redirect(
      `/prestamos/${created.id}?message=${encodeURIComponent(
        `Renovación creada: préstamo ${created.loan_number}.`,
      )}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .rpc("renew_loan", {
      p_loan_id: loanId,
      p_new_capital: fromCents(capitalCents),
      p_first_due_date: firstDueDate,
      p_notes: notes || null,
    })
    .single<{ id: string; loan_number: string }>();

  if (error) {
    fail(backTo, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/prestamos");
  revalidatePath("/renovaciones");
  revalidatePath("/contabilidad");
  redirect(
    `/prestamos/${data.id}?message=${encodeURIComponent(
      `Renovación creada: préstamo ${data.loan_number}.`,
    )}`,
  );
}
