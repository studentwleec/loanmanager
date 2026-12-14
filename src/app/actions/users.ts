"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth";
import { devGet } from "@/lib/dev/db";
import { isDevSqlite } from "@/lib/dev/mode";
import type { DevUserRow } from "@/lib/dev/rows";
import {
  devCountActiveAdmins,
  devCreateUser,
  devResetUserPassword,
  devUpdateUser,
} from "@/lib/dev/write";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

const roleCodes = ["admin", "collector"] as const;

async function roleIdFor(code: string): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("roles")
    .select("id, code")
    .eq("code", code)
    .maybeSingle<{ id: number; code: string }>();
  return data?.id ?? null;
}

export async function createUserAction(formData: FormData) {
  const admin = await requireAdmin();

  const fullName = clean(formData.get("full_name"));
  const email = clean(formData.get("email")).toLowerCase();
  const phone = clean(formData.get("phone"));
  const password = clean(formData.get("password"));
  const role = clean(formData.get("role")) || "collector";

  if (fullName.length < 2) fail("/usuarios", "El nombre es obligatorio.");
  if (!z.string().email().safeParse(email).success) fail("/usuarios", "Correo inválido.");
  if (password.length < 8) {
    fail("/usuarios", "La contraseña debe tener al menos 8 caracteres.");
  }
  if (!roleCodes.includes(role as (typeof roleCodes)[number])) {
    fail("/usuarios", "Rol inválido.");
  }

  if (isDevSqlite()) {
    try {
      devCreateUser(
        {
          email,
          fullName,
          phone: phone || null,
          role: role as "admin" | "collector",
          password,
        },
        admin,
      );
    } catch (cause) {
      fail("/usuarios", cause instanceof Error ? cause.message : "No se pudo crear el usuario.");
    }
    revalidatePath("/usuarios");
    redirect(
      `/usuarios?message=${encodeURIComponent(
        `Usuario ${fullName} creado con rol ${role === "admin" ? "Administrador" : "Cobrador"}.`,
      )}`,
    );
  }

  const roleId = await roleIdFor(role);
  if (!roleId) fail("/usuarios", "No se encontró el rol solicitado.");

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (cause) {
    fail("/usuarios", cause instanceof Error ? cause.message : "Falta la service role key.");
  }

  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (authError || !authData.user) {
    fail(
      "/usuarios",
      authError?.message === "A user with this email address has already been registered"
        ? "Ya existe un usuario con ese correo."
        : (authError?.message ?? "No se pudo crear el usuario."),
    );
  }

  const { error: profileError } = await adminClient.from("users").insert({
    id: authData.user.id,
    email,
    full_name: fullName,
    phone: phone || null,
    role_id: roleId,
    status: "active",
  });

  if (profileError) {
    await adminClient.auth.admin.deleteUser(authData.user.id);
    fail("/usuarios", profileError.message);
  }

  revalidatePath("/usuarios");
  redirect(
    `/usuarios?message=${encodeURIComponent(
      `Usuario ${fullName} creado con rol ${role === "admin" ? "Administrador" : "Cobrador"}.`,
    )}`,
  );
}

export async function updateUserAction(formData: FormData) {
  const admin = await requireAdmin();

  const id = clean(formData.get("id"));
  const fullName = clean(formData.get("full_name"));
  const phone = clean(formData.get("phone"));
  const role = clean(formData.get("role"));
  const status = clean(formData.get("status"));

  if (!z.string().uuid().safeParse(id).success) fail("/usuarios", "Usuario inválido.");
  if (fullName.length < 2) fail("/usuarios", "El nombre es obligatorio.");
  if (!roleCodes.includes(role as (typeof roleCodes)[number])) {
    fail("/usuarios", "Rol inválido.");
  }
  if (!["active", "inactive"].includes(status)) {
    fail("/usuarios", "Estado inválido.");
  }
  if (id === admin.id && (role !== "admin" || status !== "active")) {
    fail("/usuarios", "No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.");
  }

  if (isDevSqlite()) {
    const target = devGet<DevUserRow>("select * from users where id = ?", id);
    if (!target) fail("/usuarios", "Usuario no encontrado.");
    const demotingAdmin =
      target.role_code === "admin" &&
      target.status === "active" &&
      (role !== "admin" || status !== "active");
    if (demotingAdmin && devCountActiveAdmins() <= 1) {
      fail("/usuarios", "Debe existir al menos un administrador activo.");
    }
    try {
      devUpdateUser(
        id,
        {
          fullName,
          phone: phone || null,
          role: role as "admin" | "collector",
          status: status as "active" | "inactive",
        },
        admin,
      );
    } catch (cause) {
      fail("/usuarios", cause instanceof Error ? cause.message : "No se pudo actualizar.");
    }
    revalidatePath("/usuarios");
    redirect(`/usuarios?message=${encodeURIComponent("Usuario actualizado.")}`);
  }

  const supabase = await createSupabaseServerClient();

  if (role !== "admin" || status === "inactive") {
    const { data: adminRole } = await supabase
      .from("roles")
      .select("id")
      .eq("code", "admin")
      .maybeSingle<{ id: number }>();

    if (adminRole) {
      const { count } = await supabase
        .from("users")
        .select("id", { count: "exact", head: true })
        .eq("role_id", adminRole.id)
        .eq("status", "active");

      const { data: target } = await supabase
        .from("users")
        .select("role_id, status")
        .eq("id", id)
        .maybeSingle<{ role_id: number; status: string }>();

      if (
        target?.role_id === adminRole.id &&
        target.status === "active" &&
        (count ?? 0) <= 1
      ) {
        fail("/usuarios", "Debe existir al menos un administrador activo.");
      }
    }
  }

  const roleId = await roleIdFor(role);
  if (!roleId) fail("/usuarios", "No se encontró el rol solicitado.");

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (cause) {
    fail("/usuarios", cause instanceof Error ? cause.message : "Falta la service role key.");
  }

  const { error } = await adminClient
    .from("users")
    .update({
      full_name: fullName,
      phone: phone || null,
      role_id: roleId,
      status,
    })
    .eq("id", id);

  if (error) fail("/usuarios", error.message);

  revalidatePath("/usuarios");
  redirect(`/usuarios?message=${encodeURIComponent("Usuario actualizado.")}`);
}

export async function resetUserPasswordAction(formData: FormData) {
  const admin = await requireAdmin();

  const id = clean(formData.get("id"));
  const password = clean(formData.get("password"));

  if (!z.string().uuid().safeParse(id).success) fail("/usuarios", "Usuario inválido.");
  if (password.length < 8) {
    fail("/usuarios", "La contraseña debe tener al menos 8 caracteres.");
  }

  if (isDevSqlite()) {
    devResetUserPassword(id, password, admin);
    redirect(
      `/usuarios?message=${encodeURIComponent("Contraseña restablecida correctamente.")}`,
    );
  }

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (cause) {
    fail("/usuarios", cause instanceof Error ? cause.message : "Falta la service role key.");
  }

  const { error } = await adminClient.auth.admin.updateUserById(id, { password });

  if (error) fail("/usuarios", error.message);

  redirect(
    `/usuarios?message=${encodeURIComponent("Contraseña restablecida correctamente.")}`,
  );
}
