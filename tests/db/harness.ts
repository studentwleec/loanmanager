import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";

export const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
export const COLLECTOR_ID = "22222222-2222-4222-8222-222222222222";
export const COLLECTOR2_ID = "33333333-3333-4333-8333-333333333333";

const MIGRATIONS = [
  "0001_schema.sql",
  "0002_functions.sql",
  "0003_rls.sql",
  "0004_seed.sql",
];

export type TestDb = PGlite;

/**
 * Arranca un PostgreSQL real en memoria (PGlite) y aplica las migraciones.
 * Se crea un esquema `auth` mínimo compatible con Supabase para poder probar
 * RLS y las funciones tal como se ejecutan en producción.
 */
export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite();

  await db.exec(`
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text not null
    );
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create role anon;
    create role authenticated;
    create role service_role;
  `);

  for (const file of MIGRATIONS) {
    const sql = readFileSync(
      path.join(process.cwd(), "supabase", "migrations", file),
      "utf8",
    );
    await db.exec(sql);
  }

  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN_ID}', 'admin@test.local'),
      ('${COLLECTOR_ID}', 'cobrador@test.local'),
      ('${COLLECTOR2_ID}', 'cobrador2@test.local');

    insert into public.users (id, email, full_name, role_id)
    select v.id, v.email, v.full_name, r.id
    from (values
      ('${ADMIN_ID}'::uuid, 'admin@test.local', 'Admin Test'),
      ('${COLLECTOR_ID}'::uuid, 'cobrador@test.local', 'Cobrador Test'),
      ('${COLLECTOR2_ID}'::uuid, 'cobrador2@test.local', 'Cobrador Dos')
    ) as v(id, email, full_name)
    join public.roles r on r.code = case
      when v.email like 'admin%' then 'admin'
      else 'collector'
    end;
  `);

  return db;
}

/** Ejecuta consultas como un usuario autenticado (RLS activo). */
export async function asUser(db: TestDb, userId: string): Promise<void> {
  await db.exec("reset role;");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec("set role authenticated;");
}

/** Vuelve al rol propietario (sin RLS), equivalente a service_role. */
export async function asSuperuser(db: TestDb): Promise<void> {
  await db.exec("reset role;");
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

export async function q<T = Record<string, unknown>>(
  db: TestDb,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await db.query<T>(sql, params);
  return result.rows;
}

export async function q1<T = Record<string, unknown>>(
  db: TestDb,
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  const rows = await q<T>(db, sql, params);
  if (rows.length !== 1) {
    throw new Error(`Se esperaba 1 fila y se obtuvieron ${rows.length}`);
  }
  return rows[0];
}

/** Normaliza numeric (PGlite devuelve string) a número. */
export function num(value: unknown): number {
  return Number(value);
}

export async function createClient(
  db: TestDb,
  input: {
    name: string;
    phone?: string;
    collectorId?: string | null;
    status?: "active" | "inactive";
  },
): Promise<string> {
  const row = await q1<{ id: string }>(
    db,
    `insert into public.clients (full_name, phone, collector_id, status)
     values ($1, $2, $3, $4) returning id`,
    [
      input.name,
      input.phone ?? "809-555-0100",
      input.collectorId ?? null,
      input.status ?? "active",
    ],
  );
  return row.id;
}
