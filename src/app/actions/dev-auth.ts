"use server";

import { redirect } from "next/navigation";

import { devGet } from "@/lib/dev/db";
import { isDevSqlite } from "@/lib/dev/mode";
import { verifyPassword } from "@/lib/dev/password";
import type { DevUserRow } from "@/lib/dev/rows";
import { createDevSession } from "@/lib/dev/session";

function safeNext(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function devLoginAction(formData: FormData) {
  if (!isDevSqlite()) redirect("/login");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/dashboard"));

  if (!email || !password) {
    redirect(`/login?error=${encodeURIComponent("Ingresa tu correo y contraseña.")}`);
  }

  const user = devGet<DevUserRow>(
    "select * from users where lower(email) = lower(?)",
    email,
  );

  if (!user || !verifyPassword(password, user.password_hash)) {
    redirect(`/login?next=${encodeURIComponent(next)}&error=${encodeURIComponent("Correo o contraseña incorrectos.")}`);
  }
  if (user.status !== "active") {
    redirect(
      `/login?error=${encodeURIComponent(
        "Tu usuario está inactivo. Contacta al administrador.",
      )}`,
    );
  }

  await createDevSession(user.id);
  redirect(next);
}
