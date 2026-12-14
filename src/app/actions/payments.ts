"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin, requireUser } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import { devRegisterPayment, devVoidPayment } from "@/lib/dev/write";
import { fromCents, parseMoneyInput } from "@/lib/finance/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

const methods = ["cash", "transfer", "card", "other"] as const;

export async function registerPaymentAction(formData: FormData) {
  const actor = await requireUser();

  const installmentId = clean(formData.get("installment_id"));
  const loanId = clean(formData.get("loan_id"));
  const amountCents = parseMoneyInput(clean(formData.get("amount")));
  const method = clean(formData.get("method")) || "cash";
  const notes = clean(formData.get("notes"));
  const idempotencyKey = clean(formData.get("idempotency_key"));
  const backTo = clean(formData.get("back_to")) || `/prestamos/${loanId}`;

  if (!z.string().uuid().safeParse(installmentId).success) {
    fail(backTo, "Selecciona una cuota válida.");
  }
  if (amountCents === null || amountCents <= 0) {
    fail(backTo, "El monto del pago debe ser mayor que cero.");
  }
  if (!methods.includes(method as (typeof methods)[number])) {
    fail(backTo, "Método de pago inválido.");
  }
  if (idempotencyKey.length < 8) {
    fail(backTo, "Solicitud inválida. Recarga la página e inténtalo de nuevo.");
  }

  if (isDevSqlite()) {
    let payment: { id: string; payment_code: string };
    try {
      payment = devRegisterPayment(
        {
          installmentId,
          amountCents,
          method: method as "cash" | "transfer" | "card" | "other",
          notes: notes || null,
          idempotencyKey,
        },
        actor,
      );
    } catch (cause) {
      fail(backTo, cause instanceof Error ? cause.message : "No se pudo registrar el pago.");
    }
    revalidatePath("/dashboard");
    revalidatePath("/pagos");
    revalidatePath("/prestamos");
    if (loanId) revalidatePath(`/prestamos/${loanId}`);
    redirect(
      `/recibos/${payment.id}?message=${encodeURIComponent(
        `Pago ${payment.payment_code} registrado.`,
      )}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .rpc("register_payment", {
      p_installment_id: installmentId,
      p_amount: fromCents(amountCents),
      p_method: method,
      p_notes: notes || null,
      p_idempotency_key: idempotencyKey,
    })
    .single<{ id: string; payment_code: string }>();

  if (error) {
    fail(backTo, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/pagos");
  revalidatePath("/prestamos");
  if (loanId) revalidatePath(`/prestamos/${loanId}`);
  redirect(
    `/recibos/${data.id}?message=${encodeURIComponent(
      `Pago ${data.payment_code} registrado.`,
    )}`,
  );
}

export async function voidPaymentAction(formData: FormData) {
  const admin = await requireAdmin();

  const paymentId = clean(formData.get("payment_id"));
  const reason = clean(formData.get("reason"));

  if (!z.string().uuid().safeParse(paymentId).success) {
    fail("/pagos", "Pago inválido.");
  }
  if (reason.length < 5) {
    fail(`/recibos/${paymentId}`, "Indica un motivo de anulación de al menos 5 caracteres.");
  }

  if (isDevSqlite()) {
    try {
      devVoidPayment(paymentId, reason, admin);
    } catch (cause) {
      fail(`/recibos/${paymentId}`, cause instanceof Error ? cause.message : "No se pudo anular.");
    }
    revalidatePath("/dashboard");
    revalidatePath("/pagos");
    revalidatePath("/contabilidad");
    redirect(
      `/recibos/${paymentId}?message=${encodeURIComponent("Pago anulado y registrado en auditoría.")}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("void_payment", {
    p_payment_id: paymentId,
    p_reason: reason,
  });

  if (error) {
    fail(`/recibos/${paymentId}`, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/pagos");
  revalidatePath("/contabilidad");
  redirect(
    `/recibos/${paymentId}?message=${encodeURIComponent("Pago anulado y registrado en auditoría.")}`,
  );
}
