/**
 * Esquema SQLite para el modo de desarrollo.
 *
 * Todo el dinero se guarda en centavos (INTEGER) para conservar exactitud.
 * Los porcentajes se guardan como fracción (0.10 = 10%).
 */

export const DEV_SCHEMA_SQL = `
pragma journal_mode = wal;
pragma foreign_keys = on;

create table if not exists users (
  id text primary key,
  email text not null unique,
  full_name text not null,
  phone text,
  role_code text not null check (role_code in ('admin', 'collector')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  password_hash text not null,
  created_at text not null,
  updated_at text not null
);

create table if not exists clients (
  id text primary key,
  code text not null unique,
  full_name text not null,
  phone text not null,
  address text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  collector_id text references users(id),
  created_by text references users(id),
  created_at text not null,
  updated_at text not null
);

create table if not exists loans (
  id text primary key,
  loan_number text not null unique,
  client_id text not null references clients(id),
  collector_id text references users(id),
  parent_loan_id text references loans(id),
  capital integer not null check (capital > 0),
  contract_rate real not null,
  profit_rate real not null,
  contract_amount integer not null default 0,
  profit_amount integer not null default 0,
  total_debt integer not null,
  disbursed_amount integer not null,
  installment_amount integer not null,
  installments_count integer not null check (installments_count between 1 and 60),
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly')),
  start_date text not null,
  first_due_date text not null,
  status text not null default 'active' check (status in ('active', 'paid', 'settled', 'cancelled')),
  notes text,
  created_by text references users(id),
  created_at text not null,
  updated_at text not null,
  paid_at text,
  settled_at text,
  settled_balance integer
);

create table if not exists installments (
  id text primary key,
  loan_id text not null references loans(id),
  number integer not null,
  due_date text not null,
  amount integer not null check (amount >= 0),
  paid_amount integer not null default 0 check (paid_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'partial', 'paid', 'settled')),
  created_at text not null,
  unique (loan_id, number)
);

create table if not exists payments (
  id text primary key,
  payment_code text not null unique,
  receipt_number integer not null,
  loan_id text not null references loans(id),
  installment_id text not null references installments(id),
  amount integer not null check (amount > 0),
  principal_portion integer not null,
  profit_portion integer not null,
  balance_after integer not null check (balance_after >= 0),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'card', 'other')),
  notes text,
  paid_at text not null,
  collector_id text references users(id),
  created_by text references users(id),
  idempotency_key text not null unique,
  status text not null default 'active' check (status in ('active', 'voided')),
  voided_at text,
  voided_by text,
  void_reason text,
  created_at text not null
);

create table if not exists renewals (
  id text primary key,
  original_loan_id text not null unique references loans(id),
  new_loan_id text not null unique references loans(id),
  previous_balance integer not null,
  new_capital integer not null,
  new_contract integer not null,
  new_profit integer not null,
  new_total integer not null,
  new_disbursement integer not null,
  notes text,
  created_by text references users(id),
  created_at text not null
);

create table if not exists expenses (
  id text primary key,
  expense_date text not null,
  category text not null,
  description text not null,
  amount integer not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'card', 'other')),
  created_by text references users(id),
  created_at text not null,
  voided_at text,
  voided_by text references users(id),
  void_reason text
);

create table if not exists cash_movements (
  id integer primary key autoincrement,
  movement_date text not null,
  type text not null,
  direction text not null check (direction in ('in', 'out', 'none')),
  amount integer not null,
  capital_portion integer not null default 0,
  profit_portion integer not null default 0,
  contract_portion integer not null default 0,
  reference_type text,
  reference_id text,
  description text not null,
  created_by text references users(id),
  created_at text not null
);

create table if not exists audit_logs (
  id integer primary key autoincrement,
  actor_id text references users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details text,
  created_at text not null
);

create table if not exists business_settings (
  id integer primary key check (id = 1),
  business_name text not null,
  legal_name text,
  logo_url text,
  business_phone text,
  business_address text,
  currency_code text not null default 'DOP',
  currency_symbol text not null default 'RD$',
  locale text not null default 'es-DO',
  timezone text not null default 'America/Santo_Domingo',
  contract_rate real not null default 0.10,
  profit_rate real not null default 0.30,
  default_installments integer not null default 10,
  default_frequency text not null default 'weekly',
  renewal_min_paid_installments integer not null default 8,
  receipt_prefix text not null default 'REC',
  loan_prefix text not null default 'P',
  client_prefix text not null default 'CLI',
  receipt_footer text not null,
  late_fee_enabled integer not null default 0,
  updated_at text not null
);

create table if not exists counters (
  name text primary key,
  value integer not null
);

create index if not exists clients_collector_idx on clients (collector_id);
create index if not exists clients_status_idx on clients (status);
create index if not exists loans_client_idx on loans (client_id);
create index if not exists loans_collector_idx on loans (collector_id);
create index if not exists loans_status_idx on loans (status);
create index if not exists installments_loan_idx on installments (loan_id);
create index if not exists installments_due_idx on installments (due_date);
create index if not exists payments_loan_idx on payments (loan_id);
create index if not exists payments_collector_idx on payments (collector_id);
create index if not exists payments_paid_at_idx on payments (paid_at desc);
create index if not exists movements_date_idx on cash_movements (movement_date desc);
create index if not exists expenses_date_idx on expenses (expense_date desc);
`;
