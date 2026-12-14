import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Formatea una fecha ISO (YYYY-MM-DD) sin desfase de zona horaria. */
export function formatDate(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" },
  locale = "es-DO",
): string {
  if (!value) return "—";
  const date =
    typeof value === "string"
      ? new Date(`${value.slice(0, 10)}T12:00:00`)
      : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, options).format(date);
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale = "es-DO",
): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Formatea el período devuelto por los reportes (día, semana o mes). */
export function formatPeriod(
  value: string | null | undefined,
  group: "day" | "week" | "month" | string,
  locale = "es-DO",
): string {
  if (!value) return "—";
  if (group === "month" && /^\d{4}-\d{2}$/.test(value)) {
    const date = new Date(`${value}-01T12:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(date);
  }
  return formatDate(value, { day: "2-digit", month: "short", year: "numeric" }, locale);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function humanizeError(message: string): string {
  const known: Record<string, string> = {
    "23505": "Ya existe un registro con esos datos.",
    "23503": "El registro está vinculado a otros datos y no puede modificarse.",
    "42501": "No tienes permisos para realizar esta operación.",
    "28000": "Tu sesión expiró. Inicia sesión de nuevo.",
  };
  for (const [code, text] of Object.entries(known)) {
    if (message.includes(code)) return text;
  }
  return message;
}
