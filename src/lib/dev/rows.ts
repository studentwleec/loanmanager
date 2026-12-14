export type DevRole = "admin" | "collector";

export interface DevUserRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_code: DevRole;
  status: "active" | "inactive";
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface DevClientRow {
  id: string;
  code: string;
  full_name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  status: "active" | "inactive";
  collector_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DevLoanRow {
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
  frequency: "weekly" | "biweekly" | "monthly";
  start_date: string;
  first_due_date: string;
  status: "active" | "paid" | "settled" | "cancelled";
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  settled_at: string | null;
  settled_balance: number | null;
}

export interface DevInstallmentRow {
  id: string;
  loan_id: string;
  number: number;
  due_date: string;
  amount: number;
  paid_amount: number;
  status: "pending" | "partial" | "paid" | "settled";
  created_at: string;
}

export interface DevPaymentRow {
  id: string;
  payment_code: string;
  receipt_number: number;
  loan_id: string;
  installment_id: string;
  amount: number;
  principal_portion: number;
  profit_portion: number;
  balance_after: number;
  method: "cash" | "transfer" | "card" | "other";
  notes: string | null;
  paid_at: string;
  collector_id: string | null;
  created_by: string | null;
  idempotency_key: string;
  status: "active" | "voided";
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_at: string;
}

export interface DevRenewalRow {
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

export interface DevExpenseRow {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  method: "cash" | "transfer" | "card" | "other";
  created_by: string | null;
  created_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
}

export interface DevMovementRow {
  id: number;
  movement_date: string;
  type: string;
  direction: "in" | "out" | "none";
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

export interface DevSettingsRow {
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
  default_frequency: "weekly" | "biweekly" | "monthly";
  renewal_min_paid_installments: number;
  receipt_prefix: string;
  loan_prefix: string;
  client_prefix: string;
  receipt_footer: string;
  late_fee_enabled: number;
  updated_at: string;
}
