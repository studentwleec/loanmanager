"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin, getCurrentUser } from "@/lib/auth";
import { isDevSqlite } from "@/lib/dev/mode";
import { saveDevLogo } from "@/lib/dev/uploads";
import {
  devChangeOwnPassword,
  devUpdateOwnProfile,
  devUpdateSettings,
} from "@/lib/dev/write";
import { percentToRate } from "@/lib/finance/money";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(message: string): never {
  redirect(`/configuracion?error=${encodeURIComponent(message)}`);
}

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

const frequencies = ["weekly", "biweekly", "monthly"] as const;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

export async function updateSettingsAction(formData: FormData) {
  const admin = await requireAdmin();

  const businessName = clean(formData.get("business_name"));
  const contractRate = percentToRate(clean(formData.get("contract_rate")));
  const profitRate = percentToRate(clean(formData.get("profit_rate")));
  const installments = Number(clean(formData.get("default_installments")));
  const frequency = clean(formData.get("default_frequency"));
  const renewalMin = Number(clean(formData.get("renewal_min_paid_installments")));
  const receiptPrefix = clean(formData.get("receipt_prefix"));
  const loanPrefix = clean(formData.get("loan_prefix"));
  const clientPrefix = clean(formData.get("client_prefix"));
  const timezone = clean(formData.get("timezone"));
  const locale = clean(formData.get("locale"));
  const currencySymbol = clean(formData.get("currency_symbol"));
  const currencyCode = clean(formData.get("currency_code"));

  if (businessName.length < 2) fail("El nombre del negocio es obligatorio.");
  if (contractRate === null) fail("El porcentaje de contrato no es válido.");
  if (profitRate === null) fail("El porcentaje de ganancia no es válido.");
  if (!Number.isInteger(installments) || installments < 1 || installments > 60) {
    fail("Las cuotas por defecto deben estar entre 1 y 60.");
  }
  if (!frequencies.includes(frequency as (typeof frequencies)[number])) {
    fail("Frecuencia por defecto inválida.");
  }
  if (!Number.isInteger(renewalMin) || renewalMin < 0 || renewalMin > 60) {
    fail("El mínimo de cuotas para renovar no es válido.");
  }
  if (!/^[A-Za-z0-9]{1,10}$/.test(receiptPrefix)) {
    fail("El prefijo de recibo debe ser alfanumérico (máx. 10).");
  }
  if (!/^[A-Za-z0-9]{1,10}$/.test(loanPrefix)) {
    fail("El prefijo de préstamo debe ser alfanumérico (máx. 10).");
  }
  if (!/^[A-Za-z0-9]{1,10}$/.test(clientPrefix)) {
    fail("El prefijo de cliente debe ser alfanumérico (máx. 10).");
  }
  if (!timezone) fail("La zona horaria es obligatoria.");
  if (!locale) fail("El idioma es obligatorio.");
  if (!currencySymbol) fail("El símbolo de moneda es obligatorio.");
  if (!/^[A-Z]{3}$/.test(currencyCode)) fail("El código de moneda debe tener 3 letras (ISO).");

  if (isDevSqlite()) {
    let logoUrl: string | null | undefined;
    const logo = formData.get("logo");
    if (logo instanceof File && logo.size > 0) {
      if (logo.size > 2 * 1024 * 1024) fail("El logo no puede superar 2 MB.");
      if (!ALLOWED_LOGO_TYPES.includes(logo.type)) {
        fail("El logo debe ser PNG, JPG, WEBP o SVG.");
      }
      try {
        logoUrl = await saveDevLogo(logo);
      } catch (cause) {
        fail(cause instanceof Error ? cause.message : "No se pudo guardar el logo.");
      }
    }
    if (clean(formData.get("remove_logo")) === "1") logoUrl = null;

    devUpdateSettings(
      {
        businessName,
        legalName: clean(formData.get("legal_name")) || null,
        businessPhone: clean(formData.get("business_phone")) || null,
        businessAddress: clean(formData.get("business_address")) || null,
        logoUrl,
        currencyCode,
        currencySymbol,
        locale,
        timezone,
        contractRate,
        profitRate,
        installments,
        frequency: frequency as "weekly" | "biweekly" | "monthly",
        renewalMin,
        receiptPrefix,
        loanPrefix,
        clientPrefix,
        receiptFooter:
          clean(formData.get("receipt_footer")) ||
          "Gracias por su pago. Conserve este recibo como comprobante.",
      },
      admin,
    );

    revalidatePath("/configuracion");
    revalidatePath("/dashboard");
    revalidatePath("/login");
    redirect(`/configuracion?message=${encodeURIComponent("Configuración guardada.")}`);
  }

  const supabase = await createSupabaseServerClient();

  let logoUrl: string | null | undefined;
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 2 * 1024 * 1024) fail("El logo no puede superar 2 MB.");
    if (!ALLOWED_LOGO_TYPES.includes(logo.type)) {
      fail("El logo debe ser PNG, JPG, WEBP o SVG.");
    }
    const extension =
      logo.type === "image/png"
        ? "png"
        : logo.type === "image/jpeg"
          ? "jpg"
          : logo.type === "image/webp"
            ? "webp"
            : "svg";
    const path = `logo-${Date.now()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("branding")
      .upload(path, logo, { upsert: true, contentType: logo.type });

    if (uploadError) fail(`No se pudo subir el logo: ${uploadError.message}`);

    const { data: publicUrl } = supabase.storage.from("branding").getPublicUrl(path);
    logoUrl = publicUrl.publicUrl;
  }

  if (clean(formData.get("remove_logo")) === "1") {
    logoUrl = null;
  }

  const payload: Record<string, unknown> = {
    business_name: businessName,
    legal_name: clean(formData.get("legal_name")) || null,
    business_phone: clean(formData.get("business_phone")) || null,
    business_address: clean(formData.get("business_address")) || null,
    currency_code: currencyCode.toUpperCase(),
    currency_symbol: currencySymbol,
    locale,
    timezone,
    contract_rate: contractRate,
    profit_rate: profitRate,
    default_installments: installments,
    default_frequency: frequency,
    renewal_min_paid_installments: renewalMin,
    receipt_prefix: receiptPrefix.toUpperCase(),
    loan_prefix: loanPrefix.toUpperCase(),
    client_prefix: clientPrefix.toUpperCase(),
    receipt_footer:
      clean(formData.get("receipt_footer")) ||
      "Gracias por su pago. Conserve este recibo como comprobante.",
    updated_by: admin.id,
  };

  if (logoUrl !== undefined) payload.logo_url = logoUrl;

  const { error } = await supabase.from("business_settings").update(payload).eq("id", 1);

  if (error) fail(error.message);

  revalidatePath("/configuracion");
  revalidatePath("/dashboard");
  revalidatePath("/login");
  redirect(`/configuracion?message=${encodeURIComponent("Configuración guardada.")}`);
}

export async function updateOwnProfileAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const fullName = clean(formData.get("full_name"));
  const phone = clean(formData.get("phone"));

  if (fullName.length < 2) {
    redirect(`/perfil?error=${encodeURIComponent("El nombre es obligatorio.")}`);
  }

  if (isDevSqlite()) {
    devUpdateOwnProfile(user.id, fullName, phone || null);
    revalidatePath("/perfil");
    redirect(`/perfil?message=${encodeURIComponent("Perfil actualizado.")}`);
  }

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch (cause) {
    redirect(
      `/perfil?error=${encodeURIComponent(
        cause instanceof Error ? cause.message : "Falta la service role key.",
      )}`,
    );
  }

  const { error } = await adminClient
    .from("users")
    .update({ full_name: fullName, phone: phone || null })
    .eq("id", user.id);

  if (error) {
    redirect(`/perfil?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/perfil");
  redirect(`/perfil?message=${encodeURIComponent("Perfil actualizado.")}`);
}

export async function changeOwnPasswordAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const password = clean(formData.get("password"));
  const confirm = clean(formData.get("confirm"));

  if (password.length < 8) {
    redirect(`/perfil?error=${encodeURIComponent("La contraseña debe tener al menos 8 caracteres.")}`);
  }
  if (password !== confirm) {
    redirect(`/perfil?error=${encodeURIComponent("Las contraseñas no coinciden.")}`);
  }

  if (isDevSqlite()) {
    devChangeOwnPassword(user.id, password);
    redirect(`/perfil?message=${encodeURIComponent("Contraseña actualizada.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    redirect(`/perfil?error=${encodeURIComponent(error.message)}`);
  }

  redirect(`/perfil?message=${encodeURIComponent("Contraseña actualizada.")}`);
}
