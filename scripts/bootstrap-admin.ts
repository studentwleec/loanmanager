/**
 * Crea (o repara) el primer usuario administrador de LoanManager Pro.
 *
 * Requisitos:
 *   - Migraciones aplicadas en el proyecto Supabase (roles sembrados).
 *   - .env.local con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
 *
 * Uso:
 *   npm run bootstrap -- --email=admin@negocio.com --password=Secreta123 --name="Ana Pérez"
 *
 * También acepta variables de entorno:
 *   BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_NAME,
 *   BOOTSTRAP_ADMIN_PHONE
 */

import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: [".env.local", ".env"] });

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : undefined;
}

const email = (arg("email") ?? process.env.BOOTSTRAP_ADMIN_EMAIL ?? "").trim().toLowerCase();
const password = arg("password") ?? process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
const fullName = (arg("name") ?? process.env.BOOTSTRAP_ADMIN_NAME ?? "").trim();
const phone = (arg("phone") ?? process.env.BOOTSTRAP_ADMIN_PHONE ?? "").trim();

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

if (!url || !serviceRoleKey) {
  fail(
    "Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY. " +
      "Copia .env.example a .env.local y completa las credenciales.",
  );
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  fail("Indica un correo válido con --email=...");
}
if (password.length < 8) {
  fail("La contraseña debe tener al menos 8 caracteres (--password=...).");
}
if (fullName.length < 2) {
  fail("Indica el nombre del administrador con --name=\"Nombre Apellido\".");
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log("\nLoanManager Pro · bootstrap del administrador\n");

  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("id, code")
    .eq("code", "admin")
    .maybeSingle<{ id: number; code: string }>();

  if (roleError) fail(`No se pudo leer la tabla de roles: ${roleError.message}`);
  if (!role) {
    fail("No existe el rol 'admin'. Aplica las migraciones (0004_seed.sql) primero.");
  }

  // Busca un usuario de auth existente con ese correo (por si se reintenta).
  let userId: string | null = null;
  let created = false;

  const { data: createdUser, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createError) {
    const alreadyExists = /already|registered|exists/i.test(createError.message);
    if (!alreadyExists) fail(`No se pudo crear el usuario: ${createError.message}`);
    console.log("· El usuario de auth ya existe; se reutilizará y actualizará la contraseña.");

    const { data: list, error: listError } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listError) fail(`No se pudo listar usuarios: ${listError.message}`);

    const existing = list.users.find((user) => user.email?.toLowerCase() === email);
    if (!existing) fail("El correo existe pero no se pudo localizar en auth.");
    userId = existing.id;

    const { error: updateAuthError } = await supabase.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (updateAuthError) fail(`No se pudo actualizar la contraseña: ${updateAuthError.message}`);
  } else {
    if (!createdUser.user) fail("Supabase no devolvió el usuario creado.");
    userId = createdUser.user.id;
    created = true;
    console.log(`· Usuario de auth creado: ${email}`);
  }

  const { data: profile } = await supabase
    .from("users")
    .select("id, role_id, status")
    .eq("id", userId)
    .maybeSingle<{ id: string; role_id: number; status: string }>();

  if (profile) {
    const { error } = await supabase
      .from("users")
      .update({
        email,
        full_name: fullName,
        phone: phone || null,
        role_id: role.id,
        status: "active",
      })
      .eq("id", userId);
    if (error) fail(`No se pudo actualizar el perfil: ${error.message}`);
    console.log("· Perfil existente actualizado a administrador activo.");
  } else {
    const { error } = await supabase.from("users").insert({
      id: userId,
      email,
      full_name: fullName,
      phone: phone || null,
      role_id: role.id,
      status: "active",
    });
    if (error) fail(`No se pudo crear el perfil público: ${error.message}`);
    console.log("· Perfil público creado con rol administrador.");
  }

  const { error: settingsError } = await supabase
    .from("business_settings")
    .update({ updated_by: userId })
    .eq("id", 1);
  if (settingsError) {
    console.warn(`· Aviso: no se pudo asociar updated_by en settings (${settingsError.message}).`);
  }

  console.log(`
✔ Administrador listo${created ? " (nuevo)" : ""}
  Correo:  ${email}
  Nombre:  ${fullName}

  Inicia sesión en /login con ese correo y la contraseña indicada.
  Cambia la contraseña desde "Mi perfil" después del primer acceso.
`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
