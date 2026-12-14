"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import {
  devCreateClient,
  devToggleClientStatus,
  devUpdateClient,
} from "@/lib/dev/write";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const clientSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120, "El nombre es demasiado largo."),
  phone: z
    .string()
    .trim()
    .min(7, "El teléfono debe tener al menos 7 caracteres.")
    .max(30, "El teléfono es demasiado largo."),
  address: z.string().trim().max(250).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  collector_id: z.string().uuid().optional().or(z.literal("")),
  status: z.enum(["active", "inactive"]).default("active"),
});

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function createClientAction(formData: FormData) {
  const admin = await requireAdmin();

  const parsed = clientSchema.safeParse({
    full_name: clean(formData.get("full_name")),
    phone: clean(formData.get("phone")),
    address: clean(formData.get("address")),
    notes: clean(formData.get("notes")),
    collector_id: clean(formData.get("collector_id")) || undefined,
    status: clean(formData.get("status")) || "active",
  });

  if (!parsed.success) {
    fail("/clientes/nuevo", parsed.error.issues[0]?.message ?? "Datos inválidos.");
  }

  if (isDevSqlite()) {
    let id: string;
    try {
      id = devCreateClient(
        {
          fullName: parsed.data.full_name,
          phone: parsed.data.phone,
          address: parsed.data.address || null,
          notes: parsed.data.notes || null,
          collectorId: parsed.data.collector_id || null,
          status: parsed.data.status,
        },
        admin,
      );
    } catch (cause) {
      fail("/clientes/nuevo", cause instanceof Error ? cause.message : "No se pudo crear el cliente.");
    }
    revalidatePath("/clientes");
    revalidatePath("/dashboard");
    redirect(`/clientes/${id}?message=${encodeURIComponent("Cliente creado correctamente.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .insert({
      full_name: parsed.data.full_name,
      phone: parsed.data.phone,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
      collector_id: parsed.data.collector_id || null,
      status: parsed.data.status,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) {
    fail("/clientes/nuevo", error.message);
  }

  revalidatePath("/clientes");
  revalidatePath("/dashboard");
  redirect(`/clientes/${data.id}?message=${encodeURIComponent("Cliente creado correctamente.")}`);
}

export async function updateClientAction(formData: FormData) {
  const admin = await requireAdmin();

  const id = clean(formData.get("id"));
  if (!z.string().uuid().safeParse(id).success) {
    fail("/clientes", "Cliente inválido.");
  }

  const parsed = clientSchema.safeParse({
    full_name: clean(formData.get("full_name")),
    phone: clean(formData.get("phone")),
    address: clean(formData.get("address")),
    notes: clean(formData.get("notes")),
    collector_id: clean(formData.get("collector_id")) || undefined,
    status: clean(formData.get("status")) || "active",
  });

  if (!parsed.success) {
    fail(`/clientes/${id}/editar`, parsed.error.issues[0]?.message ?? "Datos inválidos.");
  }

  if (isDevSqlite()) {
    try {
      devUpdateClient(
        id,
        {
          fullName: parsed.data.full_name,
          phone: parsed.data.phone,
          address: parsed.data.address || null,
          notes: parsed.data.notes || null,
          collectorId: parsed.data.collector_id || null,
          status: parsed.data.status,
        },
        admin,
      );
    } catch (cause) {
      fail(`/clientes/${id}/editar`, cause instanceof Error ? cause.message : "No se pudo actualizar.");
    }
    revalidatePath("/clientes");
    revalidatePath(`/clientes/${id}`);
    redirect(`/clientes/${id}?message=${encodeURIComponent("Cliente actualizado.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("clients")
    .update({
      full_name: parsed.data.full_name,
      phone: parsed.data.phone,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
      collector_id: parsed.data.collector_id || null,
      status: parsed.data.status,
    })
    .eq("id", id);

  if (error) {
    fail(`/clientes/${id}/editar`, error.message);
  }

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(`/clientes/${id}?message=${encodeURIComponent("Cliente actualizado.")}`);
}

export async function toggleClientStatusAction(formData: FormData) {
  const admin = await requireAdmin();

  const id = clean(formData.get("id"));
  const status = clean(formData.get("status"));
  if (!z.string().uuid().safeParse(id).success || !["active", "inactive"].includes(status)) {
    fail("/clientes", "Solicitud inválida.");
  }

  if (isDevSqlite()) {
    devToggleClientStatus(id, status as "active" | "inactive", admin);
    revalidatePath("/clientes");
    revalidatePath(`/clientes/${id}`);
    redirect(
      `/clientes/${id}?message=${encodeURIComponent(
        status === "active" ? "Cliente activado." : "Cliente desactivado.",
      )}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("clients")
    .update({ status })
    .eq("id", id);

  if (error) {
    fail(`/clientes/${id}`, error.message);
  }

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  redirect(
    `/clientes/${id}?message=${encodeURIComponent(
      status === "active" ? "Cliente activado." : "Cliente desactivado.",
    )}`,
  );
}
