import { formatMoney, toCents } from "@/lib/finance/money";
import type { BusinessSettings } from "@/lib/types";

type MoneySettings = Pick<BusinessSettings, "currency_symbol" | "locale">;

const FALLBACK: MoneySettings = { currency_symbol: "RD$", locale: "es-DO" };

/** Formatea un importe en unidades monetarias (como llega de PostgreSQL). */
export function money(
  amount: number | string | null | undefined,
  settings: MoneySettings = FALLBACK,
): string {
  if (amount === null || amount === undefined) return "—";
  const value = Number(amount);
  if (!Number.isFinite(value)) return "—";
  return formatMoney(toCents(value), {
    symbol: settings.currency_symbol,
    locale: settings.locale,
  });
}

/** Formatea un importe que ya está en centavos. */
export function moneyCents(
  cents: number | null | undefined,
  settings: MoneySettings = FALLBACK,
): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  return formatMoney(cents, {
    symbol: settings.currency_symbol,
    locale: settings.locale,
  });
}

export function moneyCompact(
  amount: number | string | null | undefined,
  settings: MoneySettings = FALLBACK,
): string {
  if (amount === null || amount === undefined) return "—";
  const value = Number(amount);
  if (!Number.isFinite(value)) return "—";
  return formatMoney(toCents(value), {
    symbol: settings.currency_symbol,
    locale: settings.locale,
  });
}
