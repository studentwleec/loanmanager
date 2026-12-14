/**
 * Fechas de negocio.
 *
 * Las fechas de vencimiento se almacenan como `date` (sin hora) y se manejan
 * como strings ISO "YYYY-MM-DD" en UTC para evitar desplazamientos por zona
 * horaria. "Hoy" se calcula en la zona horaria configurada del negocio.
 */

export type ISODate = string;

export const WEEK_DAYS = 7;

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Fecha actual (YYYY-MM-DD) en la zona horaria indicada. */
export function todayISO(timeZone = "America/Santo_Domingo"): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function toUTCDate(iso: ISODate): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUTCDate(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function addDaysISO(iso: ISODate, days: number): ISODate {
  const date = toUTCDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return fromUTCDate(date);
}

export function addMonthsISO(iso: ISODate, months: number): ISODate {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return fromUTCDate(target);
}

export function diffDaysISO(from: ISODate, to: ISODate): number {
  return Math.round(
    (toUTCDate(to).getTime() - toUTCDate(from).getTime()) / 86_400_000,
  );
}

/** Lunes de la semana de la fecha indicada. */
export function startOfWeekISO(iso: ISODate): ISODate {
  const date = toUTCDate(iso);
  const day = date.getUTCDay(); // 0 = domingo
  const delta = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + delta);
  return fromUTCDate(date);
}

export function startOfMonthISO(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonthISO(iso: ISODate): ISODate {
  const [year, month] = iso.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

export function isBeforeISO(a: ISODate, b: ISODate): boolean {
  return a < b;
}

export function isAfterISO(a: ISODate, b: ISODate): boolean {
  return a > b;
}

export function isBetweenISO(value: ISODate, from: ISODate, to: ISODate): boolean {
  return value >= from && value <= to;
}

/** Formatea una fecha ISO sin problemas de zona horaria. */
export function formatDate(
  iso: ISODate | null | undefined,
  options: { locale?: string; style?: "short" | "long" | "numeric" } = {},
): string {
  if (!iso) return "—";
  const { locale = "es-DO", style = "short" } = options;
  const date = toUTCDate(iso.slice(0, 10));

  const formatOptions: Intl.DateTimeFormatOptions =
    style === "long"
      ? { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }
      : style === "numeric"
        ? { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }
        : { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" };

  return new Intl.DateTimeFormat(locale, formatOptions).format(date);
}

export function formatDateTime(
  value: string | Date | null | undefined,
  options: { locale?: string; timeZone?: string } = {},
): string {
  if (!value) return "—";
  const { locale = "es-DO", timeZone = "America/Santo_Domingo" } = options;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function formatTime(
  value: string | Date | null | undefined,
  options: { locale?: string; timeZone?: string } = {},
): string {
  if (!value) return "—";
  const { locale = "es-DO", timeZone = "America/Santo_Domingo" } = options;
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function monthLabel(iso: ISODate, locale = "es-DO"): string {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(toUTCDate(iso));
}
