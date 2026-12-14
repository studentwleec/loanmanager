/**
 * Utilidades monetarias.
 *
 * Todo el dinero se maneja internamente como enteros en la unidad mínima
 * (centavos). Esto elimina los errores de coma flotante que producen los
 * cálculos financieros con `number` decimales.
 *
 * 1 unidad monetaria = 100 centavos.
 */

export type Cents = number;

export class FinanceError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "FinanceError";
    this.code = code;
  }
}

/** Redondeo comercial (mitad hacia arriba) para valores positivos. */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/** Convierte unidades monetarias (ej. 1500.25) a centavos (150025). */
export function toCents(amount: number): Cents {
  return roundHalfUp(amount * 100);
}

/** Convierte centavos a unidades monetarias. Solo para presentación. */
export function fromCents(cents: Cents): number {
  return Math.round(cents) / 100;
}

/**
 * Aplica una tasa (0.10 = 10%) sobre un monto en centavos, redondeando a
 * centavos con la regla comercial.
 */
export function applyRate(cents: Cents, rate: number): Cents {
  return roundHalfUp(cents * rate);
}

/** Distribuye un total en `count` partes iguales sin perder ni un centavo. */
export function splitEven(total: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new FinanceError("INVALID_COUNT", "El número de cuotas debe ser mayor que cero.");
  }
  if (!Number.isInteger(total) || total < 0) {
    throw new FinanceError("INVALID_TOTAL", "El total debe ser un monto válido.");
  }
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, index) =>
    index < remainder ? base + 1 : base,
  );
}

/**
 * Convierte una entrada de usuario a centavos.
 * Acepta "1,234.56", "1234.56", "1234", "$1.234,56", "1 234,56".
 * Devuelve null si no es un monto válido.
 */
export function parseMoneyInput(input: string | number | null | undefined): Cents | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return roundHalfUp(input * 100);
  }

  let raw = input.trim();
  if (!raw) return null;

  const negative = /^\(.*\)$/.test(raw) || raw.startsWith("-");
  raw = raw.replace(/[()]/g, "").replace(/^-/, "");

  // Elimina símbolos de moneda, letras y espacios.
  raw = raw.replace(/[^\d.,]/g, "");
  if (!raw) return null;

  const lastDot = raw.lastIndexOf(".");
  const lastComma = raw.lastIndexOf(",");
  let normalized: string;

  if (lastDot >= 0 && lastComma >= 0) {
    // El último separador es el decimal.
    if (lastComma > lastDot) {
      normalized = raw.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = raw.replace(/,/g, "");
    }
  } else if (lastComma >= 0) {
    const decimals = raw.length - lastComma - 1;
    if (decimals === 3 && raw.replace(/,/g, "").length > 3) {
      normalized = raw.replace(/,/g, "");
    } else {
      normalized = raw.replace(/,/g, ".");
    }
  } else {
    normalized = raw;
  }

  if (!/^\d*(\.\d*)?$/.test(normalized)) return null;
  if (normalized === "" || normalized === ".") return null;

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;

  const cents = roundHalfUp(value * 100);
  return negative ? -cents : cents;
}

export function formatMoney(
  cents: Cents,
  options: {
    symbol?: string;
    locale?: string;
    showSymbol?: boolean;
    decimals?: 0 | 2;
  } = {},
): string {
  const {
    symbol = "RD$",
    locale = "es-DO",
    showSymbol = true,
    decimals = 2,
  } = options;

  const negative = cents < 0;
  const value = Math.abs(cents) / 100;

  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

  return `${negative ? "-" : ""}${showSymbol ? `${symbol} ` : ""}${number}`;
}

/** Formato compacto para tarjetas KPI: 12.5K / 1.2M */
export function formatCompactMoney(
  cents: Cents,
  options: { symbol?: string; locale?: string } = {},
): string {
  const { symbol = "RD$", locale = "es-DO" } = options;
  const negative = cents < 0;
  const value = Math.abs(cents) / 100;
  const formatter = new Intl.NumberFormat(locale, {
    notation: value >= 100_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 100_000 ? 1 : 2,
    minimumFractionDigits: value >= 100_000 ? 0 : 2,
  });
  return `${negative ? "-" : ""}${symbol} ${formatter.format(value)}`;
}

/** Convierte centavos a string para inputs de formulario: 1500.25 */
export function centsToInput(cents: Cents): string {
  return (cents / 100).toFixed(2);
}

/** Porcentaje almacenado como fracción (0.3) a texto "30". */
export function rateToPercent(rate: number): string {
  const value = rate * 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** "30" o "30%" a fracción 0.3. Devuelve null si es inválido. */
export function percentToRate(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = typeof input === "number" ? String(input) : input.replace("%", "").replace(",", ".").trim();
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 10000) / 1_000_000;
}
