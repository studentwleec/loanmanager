import type { Frequency } from "@/lib/finance/loan";

export type RoleCode = "admin" | "collector";

export type ClientStatus = "active" | "inactive";
export type LoanStatus = "active" | "paid" | "settled" | "cancelled";
export type InstallmentStatus = "pending" | "partial" | "paid" | "settled";
export type EffectiveInstallmentStatus =
  | "pending"
  | "partial"
  | "paid"
  | "late"
  | "settled";
export type PaymentMethod = "cash" | "transfer" | "card" | "other";
export type PaymentStatus = "active" | "voided";
export type MovementDirection = "in" | "out" | "none";
export type MovementType =
  | "capital_injection"
  | "disbursement"
  | "contract_income"
  | "payment"
  | "payment_void"
  | "expense"
  | "other_income"
  | "renewal_settlement"
  | "adjustment";

export interface Role {
  id: number;
  code: RoleCode;
  name: string;
}

export interface AppUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: number;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
  role?: Role | null;
}

export interface CurrentUser {
  id: string;
  email: string;
  full_name: string;
  role: RoleCode;
  role_id: number;
  status: "active" | "inactive";
  phone: string | null;
}

export interface Client {
  id: string;
  code: string;
  full_name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  status: ClientStatus;
  collector_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Loan {
  id: string;
  loan_number: string;
  client_id: string;
  collector_id: string | null;
  parent_loan_id: string | null;
  capital: number;
  contract_rate: number;
  profit_rate: number;
  contract_amount: number;
  profit_amount: number;
  total_debt: number;
  disbursed_amount: number;
  installment_amount: number;
  installments_count: number;
  frequency: Frequency;
  start_date: string;
  first_due_date: string;
  status: LoanStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  settled_at: string | null;
  settled_balance: number | null;
}

export interface LoanView extends Loan {
  paid_amount: number;
  balance: number;
  principal_paid: number;
  profit_paid: number;
  paid_installments: number;
  pending_installments: number;
  overdue_installments: number;
  due_installments: number;
  next_due_date: string | null;
  client_name: string;
  client_phone: string;
  client_code: string;
  collector_name: string | null;
  is_renewed: boolean;
  renewal_eligible: boolean;
}

export interface Installment {
  id: string;
  loan_id: string;
  number: number;
  due_date: string;
  amount: number;
  paid_amount: number;
  status: InstallmentStatus;
  created_at: string;
}

export interface InstallmentView extends Installment {
  effective_status: EffectiveInstallmentStatus;
  balance: number;
  loan_number: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  collector_id: string | null;
  collector_name: string | null;
  loan_status: LoanStatus;
  total_debt: number;
}

export interface Payment {
  id: string;
  payment_code: string;
  receipt_number: number;
  loan_id: string;
  installment_id: string;
  amount: number;
  principal_portion: number;
  profit_portion: number;
  balance_after: number;
  method: PaymentMethod;
  notes: string | null;
  paid_at: string;
  collector_id: string | null;
  created_by: string | null;
  idempotency_key: string;
  status: PaymentStatus;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_at: string;
}

export interface PaymentView extends Payment {
  client_id: string;
  client_name: string;
  client_phone: string;
  client_code: string;
  loan_number: string;
  installment_number: number;
  due_date: string;
  collector_name: string | null;
  loan_capital: number;
  loan_profit: number;
  loan_total_debt: number;
  loan_status: LoanStatus;
  loan_balance: number;
}

export interface Renewal {
  id: string;
  original_loan_id: string;
  new_loan_id: string;
  previous_balance: number;
  new_capital: number;
  new_contract: number;
  new_profit: number;
  new_total: number;
  new_disbursement: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface RenewalView extends Renewal {
  original_loan_number: string;
  new_loan_number: string;
  client_id: string;
  client_name: string;
  client_code: string;
  created_by_name: string | null;
}

export interface Expense {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  method: PaymentMethod;
  created_by: string | null;
  created_at: string;
}

export interface CashMovement {
  id: number;
  movement_date: string;
  type: MovementType;
  direction: MovementDirection;
  amount: number;
  capital_portion: number;
  profit_portion: number;
  contract_portion: number;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  created_by: string | null;
  created_at: string;
}

export interface BusinessSettings {
  id: number;
  business_name: string;
  legal_name: string | null;
  logo_url: string | null;
  business_phone: string | null;
  business_address: string | null;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  timezone: string;
  contract_rate: number;
  profit_rate: number;
  default_installments: number;
  default_frequency: Frequency;
  renewal_min_paid_installments: number;
  receipt_prefix: string;
  loan_prefix: string;
  client_prefix: string;
  receipt_footer: string;
  late_fee_enabled: boolean;
  updated_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface DashboardMetrics {
  cash_balance: number;
  capital_outstanding: number;
  capital_disbursed: number;
  capital_recovered: number;
  profit_projected: number;
  profit_collected: number;
  contract_income: number;
  pending_money: number;
  active_loans: number;
  total_clients: number;
  pending_installments: number;
  overdue_installments: number;
  overdue_amount: number;
  due_today_amount: number;
  due_today_count: number;
  collected_today: number;
  collected_month: number;
  renewals_available: number;
  expenses_month: number;
}

export interface SeriesPoint {
  week_start: string;
  collected: number;
  capital: number;
  profit: number;
}

export interface DailyCollection {
  day: string;
  amount: number;
  count: number;
}
