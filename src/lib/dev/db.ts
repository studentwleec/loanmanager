/**
 * Conexión SQLite del modo desarrollo.
 *
 * Usa `node:sqlite` (incluido en Node 22.5+), sin dependencias nativas.
 * La base se crea y siembra automáticamente en el primer arranque.
 */

import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { DEFAULT_SETTINGS } from "@/lib/constants";
import { hashPassword } from "./password";
import { DEV_SCHEMA_SQL } from "./schema";

type Param = string | number | null;

interface GlobalWithDb {
  __lmDevDb?: DatabaseSync;
  __lmDevDbPath?: string;
}

const globalForDb = globalThis as unknown as GlobalWithDb;

type DatabaseSyncConstructor = typeof import("node:sqlite").DatabaseSync;
let DatabaseSyncClass: DatabaseSyncConstructor | null = null;

/**
 * Carga `node:sqlite` solo cuando se usa el modo local. Así el build de
 * producción no requiere SQLite ni falla en versiones de Node que no lo traen.
 */
function databaseSync(): DatabaseSyncConstructor {
  if (!DatabaseSyncClass) {
    const builtin = process.getBuiltinModule("node:sqlite") as
      | typeof import("node:sqlite")
      | undefined;
    if (!builtin) {
      throw new Error(
        "SQLite no está disponible en esta versión de Node. Se requiere Node 22.5 o superior.",
      );
    }
    DatabaseSyncClass = builtin.DatabaseSync;
  }
  return DatabaseSyncClass;
}

export function devDbPath(): string {
  const configured = process.env.DEV_DB_PATH?.trim();
  if (configured) return path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
  return path.join(process.cwd(), ".data", "loanmanager.db");
}

export function nowISO(): string {
  return new Date().toISOString();
}

function seed(db: DatabaseSync) {
  const settingsCount = db.prepare("select count(*) as n from business_settings").get() as {
    n: number;
  };
  if (Number(settingsCount.n) === 0) {
    db.prepare(
      `insert into business_settings (
        id, business_name, legal_name, logo_url, business_phone, business_address,
        currency_code, currency_symbol, locale, timezone, contract_rate, profit_rate,
        default_installments, default_frequency, renewal_min_paid_installments,
        receipt_prefix, loan_prefix, client_prefix, receipt_footer, late_fee_enabled,
        updated_at
      ) values (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      DEFAULT_SETTINGS.business_name,
      DEFAULT_SETTINGS.legal_name,
      DEFAULT_SETTINGS.logo_url,
      DEFAULT_SETTINGS.business_phone,
      DEFAULT_SETTINGS.business_address,
      DEFAULT_SETTINGS.currency_code,
      DEFAULT_SETTINGS.currency_symbol,
      DEFAULT_SETTINGS.locale,
      DEFAULT_SETTINGS.timezone,
      DEFAULT_SETTINGS.contract_rate,
      DEFAULT_SETTINGS.profit_rate,
      DEFAULT_SETTINGS.default_installments,
      DEFAULT_SETTINGS.default_frequency,
      DEFAULT_SETTINGS.renewal_min_paid_installments,
      DEFAULT_SETTINGS.receipt_prefix,
      DEFAULT_SETTINGS.loan_prefix,
      DEFAULT_SETTINGS.client_prefix,
      DEFAULT_SETTINGS.receipt_footer,
      0,
      nowISO(),
    );
  }

  const usersCount = db.prepare("select count(*) as n from users").get() as { n: number };
  if (Number(usersCount.n) === 0) {
    const email = (process.env.DEV_ADMIN_EMAIL?.trim() || "admin@loanmanager.local").toLowerCase();
    const password = process.env.DEV_ADMIN_PASSWORD?.trim() || "admin1234";
    const fullName = process.env.DEV_ADMIN_NAME?.trim() || "Administrador local";
    db.prepare(
      `insert into users (id, email, full_name, phone, role_code, status, password_hash, created_at, updated_at)
       values (?, ?, ?, null, 'admin', 'active', ?, ?, ?)`,
    ).run(randomUUID(), email, fullName, hashPassword(password), nowISO(), nowISO());
  }
}

export function getDevDb(): DatabaseSync {
  if (globalForDb.__lmDevDb) return globalForDb.__lmDevDb;

  const file = devDbPath();
  mkdirSync(path.dirname(file), { recursive: true });

  const db = new (databaseSync())(file);
  db.exec(DEV_SCHEMA_SQL);
  seed(db);

  globalForDb.__lmDevDb = db;
  globalForDb.__lmDevDbPath = file;
  return db;
}

/** Solo para pruebas: cierra la conexión cacheada. */
export function closeDevDb() {
  try {
    globalForDb.__lmDevDb?.close();
  } catch {
    // ignorar
  }
  globalForDb.__lmDevDb = undefined;
  globalForDb.__lmDevDbPath = undefined;
}

export function devAll<T>(sql: string, ...params: Param[]): T[] {
  return getDevDb().prepare(sql).all(...params) as unknown as T[];
}

export function devGet<T>(sql: string, ...params: Param[]): T | null {
  const row = getDevDb().prepare(sql).get(...params);
  return (row as unknown as T) ?? null;
}

export function devRun(sql: string, ...params: Param[]): number {
  const result = getDevDb().prepare(sql).run(...params);
  return Number(result.changes);
}

export function devTransaction<T>(fn: () => T): T {
  const db = getDevDb();
  db.exec("begin immediate");
  try {
    const result = fn();
    db.exec("commit");
    return result;
  } catch (error) {
    try {
      db.exec("rollback");
    } catch {
      // la transacción pudo haberse cerrado ya
    }
    throw error;
  }
}

/** Incrementa un contador dentro de una transacción y devuelve el nuevo valor. */
export function nextCounter(name: string): number {
  const row = devGet<{ value: number }>("select value from counters where name = ?", name);
  if (!row) {
    devRun("insert into counters (name, value) values (?, 1)", name);
    return 1;
  }
  const value = Number(row.value) + 1;
  devRun("update counters set value = ? where name = ?", value, name);
  return value;
}

export function defaultAdminCredentials() {
  return {
    email: (process.env.DEV_ADMIN_EMAIL?.trim() || "admin@loanmanager.local").toLowerCase(),
    password: process.env.DEV_ADMIN_PASSWORD?.trim() || "admin1234",
  };
}

export function audit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>,
) {
  devRun(
    `insert into audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
     values (?, ?, ?, ?, ?, ?)`,
    actorId,
    action,
    entityType,
    entityId,
    JSON.stringify(details),
    nowISO(),
  );
}
