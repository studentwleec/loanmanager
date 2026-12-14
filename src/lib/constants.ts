import type { Frequency } from "./finance/loan";

export const APP_NAME = "LoanManager Pro";

export const DEFAULT_SETTINGS = {
  business_name: "LoanManager Pro",
  legal_name: null as string | null,
  logo_url: null as string | null,
  business_phone: null as string | null,
  business_address: null as string | null,
  currency_code: "DOP",
  currency_symbol: "RD$",
  locale: "es-DO",
  timezone: "America/Santo_Domingo",
  contract_rate: 0.1,
  profit_rate: 0.3,
  default_installments: 10,
  default_frequency: "weekly" as Frequency,
  renewal_min_paid_installments: 8,
  receipt_prefix: "REC",
  loan_prefix: "P",
  client_prefix: "CLI",
  receipt_footer:
    "Gracias por su pago. Conserve este recibo como comprobante.",
  late_fee_enabled: false,
} as const;

export const PAYMENT_METHODS = [
  { value: "cash", label: "Efectivo" },
  { value: "transfer", label: "Transferencia" },
  { value: "card", label: "Tarjeta" },
  { value: "other", label: "Otro" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export const PAYMENT_METHOD_LABEL: Record<string, string> = Object.fromEntries(
  PAYMENT_METHODS.map((method) => [method.value, method.label]),
);

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "weekly", label: "Semanal" },
  { value: "biweekly", label: "Quincenal" },
  { value: "monthly", label: "Mensual" },
];

export const LOAN_STATUS_LABEL: Record<string, string> = {
  active: "Activo",
  paid: "Pagado",
  settled: "Renovado",
  cancelled: "Cancelado",
};

export const INSTALLMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  partial: "Parcial",
  paid: "Pagada",
  late: "Atrasada",
  settled: "Refinanciada",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  active: "Válido",
  voided: "Anulado",
};

export const MOVEMENT_TYPE_LABEL: Record<string, string> = {
  capital_injection: "Aporte de capital",
  disbursement: "Desembolso de préstamo",
  contract_income: "Contrato descontado",
  payment: "Cobro de cuota",
  payment_void: "Anulación de pago",
  expense: "Gasto",
  other_income: "Otro ingreso",
  renewal_settlement: "Saldos por renovación",
  adjustment: "Ajuste",
};

export const EXPENSE_CATEGORIES = [
  "Operativos",
  "Nómina",
  "Transporte",
  "Alquiler",
  "Servicios",
  "Marketing",
  "Impuestos",
  "Otros",
] as const;

export const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador",
  collector: "Cobrador",
};

export const PAGE_SIZE = 15;

export const MAX_MONEY_CENTS = 99_999_999_999; // RD$ 999,999,999.99

export function assertNever(value: never): never {
  throw new Error(`Valor no manejado: ${String(value)}`);
}
