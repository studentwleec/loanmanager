-- ===========================================================================
-- LoanManager Pro - 0001 Esquema base
-- PostgreSQL / Supabase
--
-- Reglas de diseño:
--  * Todo el dinero usa NUMERIC(14,2). Nunca float.
--  * Los registros financieros no se eliminan: se anulan con trazabilidad.
--  * Las claves foráneas usan ON DELETE RESTRICT en todo lo financiero.
--  * Los importes derivados se validan con restricciones CHECK.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.frequency as enum ('weekly', 'biweekly', 'monthly');
create type public.loan_status as enum ('active', 'paid', 'settled', 'cancelled');
create type public.installment_status as enum ('pending', 'partial', 'paid', 'settled');
create type public.payment_method as enum ('cash', 'transfer', 'card', 'other');
create type public.payment_status as enum ('active', 'voided');
create type public.movement_direction as enum ('in', 'out', 'none');
create type public.movement_type as enum (
  'capital_injection',
  'disbursement',
  'contract_income',
  'payment',
  'payment_void',
  'expense',
  'other_income',
  'renewal_settlement',
  'adjustment'
);

-- ---------------------------------------------------------------------------
-- Secuencias de códigos legibles
-- ---------------------------------------------------------------------------
create sequence public.client_number_seq start 1;
create sequence public.loan_number_seq start 1;
create sequence public.receipt_number_seq start 1;

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
create table public.roles (
  id smallserial primary key,
  code text not null unique check (code in ('admin', 'collector')),
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Usuarios (perfil vinculado a auth.users de Supabase)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (length(btrim(full_name)) > 0),
  phone text,
  role_id smallint not null references public.roles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index users_email_lower_key on public.users (lower(email));
create index users_role_idx on public.users (role_id);

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    default ('CLI-' || lpad(nextval('public.client_number_seq')::text, 5, '0')),
  full_name text not null check (length(btrim(full_name)) > 0),
  phone text not null check (length(btrim(phone)) >= 7),
  address text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  collector_id uuid references public.users (id) on delete set null,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clients_collector_idx on public.clients (collector_id);
create index clients_status_idx on public.clients (status);
create index clients_name_idx on public.clients (lower(full_name));

-- ---------------------------------------------------------------------------
-- Préstamos
-- ---------------------------------------------------------------------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  loan_number text not null unique
    default ('P-' || to_char(now(), 'YYYY') || '-' ||
              lpad(nextval('public.loan_number_seq')::text, 5, '0')),
  client_id uuid not null references public.clients (id) on delete restrict,
  collector_id uuid references public.users (id) on delete set null,
  parent_loan_id uuid references public.loans (id) on delete restrict,
  capital numeric(14,2) not null check (capital > 0),
  contract_rate numeric(7,6) not null check (contract_rate >= 0 and contract_rate < 1),
  profit_rate numeric(7,6) not null check (profit_rate >= 0 and profit_rate <= 5),
  contract_amount numeric(14,2) not null check (contract_amount >= 0),
  profit_amount numeric(14,2) not null check (profit_amount >= 0),
  total_debt numeric(14,2) not null check (total_debt > 0),
  disbursed_amount numeric(14,2) not null check (disbursed_amount >= 0),
  installment_amount numeric(14,2) not null check (installment_amount > 0),
  installments_count smallint not null check (installments_count between 1 and 60),
  frequency public.frequency not null default 'weekly',
  start_date date not null,
  first_due_date date not null,
  status public.loan_status not null default 'active',
  notes text,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  settled_at timestamptz,
  settled_balance numeric(14,2) check (settled_balance is null or settled_balance >= 0),
  constraint loans_total_check check (total_debt = capital + profit_amount),
  constraint loans_disbursed_check check (
    (parent_loan_id is null and disbursed_amount = capital - contract_amount)
    or (
      parent_loan_id is not null
      and disbursed_amount >= 0
      and disbursed_amount <= capital - contract_amount
    )
  ),
  constraint loans_dates_check check (first_due_date >= start_date),
  constraint loans_settled_check check (
    (status = 'settled' and settled_at is not null)
    or (status <> 'settled')
  )
);

create index loans_client_idx on public.loans (client_id);
create index loans_collector_idx on public.loans (collector_id);
create index loans_status_idx on public.loans (status);
create index loans_created_at_idx on public.loans (created_at desc);
create unique index loans_parent_unique on public.loans (parent_loan_id)
  where parent_loan_id is not null;

-- ---------------------------------------------------------------------------
-- Cuotas
-- ---------------------------------------------------------------------------
create table public.installments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans (id) on delete cascade,
  number smallint not null check (number > 0),
  due_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  status public.installment_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint installments_loan_number_unique unique (loan_id, number),
  constraint installments_paid_check check (paid_amount <= amount),
  constraint installments_status_check check (
    (status = 'paid' and paid_amount = amount)
    or (status = 'partial' and paid_amount > 0 and paid_amount < amount)
    or (status = 'pending' and paid_amount = 0)
    or (status = 'settled')
  )
);

create index installments_loan_idx on public.installments (loan_id);
create index installments_due_idx on public.installments (due_date);
create index installments_status_idx on public.installments (status);

-- ---------------------------------------------------------------------------
-- Pagos
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_code text not null unique,
  receipt_number bigint not null unique default nextval('public.receipt_number_seq'),
  loan_id uuid not null references public.loans (id) on delete restrict,
  installment_id uuid not null references public.installments (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  principal_portion numeric(14,2) not null check (principal_portion >= 0),
  profit_portion numeric(14,2) not null check (profit_portion >= 0),
  balance_after numeric(14,2) not null check (balance_after >= 0),
  method public.payment_method not null default 'cash',
  notes text,
  paid_at timestamptz not null default now(),
  collector_id uuid references public.users (id) on delete set null,
  created_by uuid references public.users (id) on delete set null,
  idempotency_key text not null unique,
  status public.payment_status not null default 'active',
  voided_at timestamptz,
  voided_by uuid references public.users (id) on delete set null,
  void_reason text,
  created_at timestamptz not null default now(),
  constraint payments_portion_check check (principal_portion + profit_portion = amount),
  constraint payments_void_check check (
    (status = 'active' and voided_at is null and void_reason is null)
    or (status = 'voided' and voided_at is not null and void_reason is not null)
  )
);

create index payments_loan_idx on public.payments (loan_id);
create index payments_installment_idx on public.payments (installment_id);
create index payments_paid_at_idx on public.payments (paid_at desc);
create index payments_collector_idx on public.payments (collector_id);
create index payments_status_idx on public.payments (status);

-- ---------------------------------------------------------------------------
-- Renovaciones
-- ---------------------------------------------------------------------------
create table public.renewals (
  id uuid primary key default gen_random_uuid(),
  original_loan_id uuid not null unique references public.loans (id) on delete restrict,
  new_loan_id uuid not null unique references public.loans (id) on delete restrict,
  previous_balance numeric(14,2) not null check (previous_balance >= 0),
  new_capital numeric(14,2) not null check (new_capital > 0),
  new_contract numeric(14,2) not null check (new_contract >= 0),
  new_profit numeric(14,2) not null check (new_profit >= 0),
  new_total numeric(14,2) not null check (new_total > 0),
  new_disbursement numeric(14,2) not null check (new_disbursement >= 0),
  notes text,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint renewals_total_check check (new_total = new_capital + new_profit)
);

create index renewals_created_idx on public.renewals (created_at desc);

-- ---------------------------------------------------------------------------
-- Gastos
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null check (length(btrim(category)) > 0),
  description text not null check (length(btrim(description)) > 0),
  amount numeric(14,2) not null check (amount > 0),
  method public.payment_method not null default 'cash',
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.users (id) on delete set null,
  void_reason text
);

create index expenses_date_idx on public.expenses (expense_date desc);
create index expenses_voided_idx on public.expenses (voided_at);

-- ---------------------------------------------------------------------------
-- Libro de movimientos de caja
-- ---------------------------------------------------------------------------
create table public.cash_movements (
  id bigserial primary key,
  movement_date timestamptz not null default now(),
  type public.movement_type not null,
  direction public.movement_direction not null,
  amount numeric(14,2) not null check (amount > 0),
  capital_portion numeric(14,2) not null default 0 check (capital_portion >= 0),
  profit_portion numeric(14,2) not null default 0 check (profit_portion >= 0),
  contract_portion numeric(14,2) not null default 0 check (contract_portion >= 0),
  reference_type text,
  reference_id uuid,
  description text not null,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index cash_movements_date_idx on public.cash_movements (movement_date desc);
create index cash_movements_type_idx on public.cash_movements (type);
create index cash_movements_reference_idx on public.cash_movements (reference_type, reference_id);

-- ---------------------------------------------------------------------------
-- Auditoría
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Configuración del negocio (fila única)
-- ---------------------------------------------------------------------------
create table public.business_settings (
  id smallint primary key default 1 check (id = 1),
  business_name text not null check (length(btrim(business_name)) > 0),
  legal_name text,
  logo_url text,
  business_phone text,
  business_address text,
  currency_code text not null default 'DOP',
  currency_symbol text not null default 'RD$',
  locale text not null default 'es-DO',
  timezone text not null default 'America/Santo_Domingo',
  contract_rate numeric(7,6) not null default 0.10
    check (contract_rate >= 0 and contract_rate < 1),
  profit_rate numeric(7,6) not null default 0.30
    check (profit_rate >= 0 and profit_rate <= 5),
  default_installments smallint not null default 10
    check (default_installments between 1 and 60),
  default_frequency public.frequency not null default 'weekly',
  renewal_min_paid_installments smallint not null default 8
    check (renewal_min_paid_installments between 0 and 60),
  receipt_prefix text not null default 'REC' check (length(btrim(receipt_prefix)) between 1 and 10),
  loan_prefix text not null default 'P' check (length(btrim(loan_prefix)) between 1 and 10),
  client_prefix text not null default 'CLI' check (length(btrim(client_prefix)) between 1 and 10),
  receipt_footer text not null default 'Gracias por su pago. Conserve este recibo como comprobante.',
  late_fee_enabled boolean not null default false,
  updated_by uuid references public.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Trigger updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger users_set_updated_at before update on public.users
  for each row execute function public.set_updated_at();
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create trigger loans_set_updated_at before update on public.loans
  for each row execute function public.set_updated_at();
create trigger installments_set_updated_at before update on public.installments
  for each row execute function public.set_updated_at();
create trigger business_settings_set_updated_at before update on public.business_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Vistas de lectura (respetan RLS de las tablas base)
-- ---------------------------------------------------------------------------
create view public.v_loans with (security_invoker = true) as
select
  l.*,
  coalesce(p.paid_amount, 0)::numeric(14,2) as paid_amount,
  (l.total_debt - coalesce(p.paid_amount, 0))::numeric(14,2) as balance,
  coalesce(p.principal_paid, 0)::numeric(14,2) as principal_paid,
  coalesce(p.profit_paid, 0)::numeric(14,2) as profit_paid,
  coalesce(i.paid_installments, 0)::int as paid_installments,
  coalesce(i.pending_installments, 0)::int as pending_installments,
  coalesce(i.overdue_installments, 0)::int as overdue_installments,
  coalesce(i.due_installments, 0)::int as due_installments,
  i.next_due_date,
  c.full_name as client_name,
  c.phone as client_phone,
  c.code as client_code,
  u.full_name as collector_name,
  exists (
    select 1 from public.renewals r where r.original_loan_id = l.id
  ) as is_renewed
from public.loans l
join public.clients c on c.id = l.client_id
left join public.users u on u.id = l.collector_id
left join lateral (
  select
    sum(pay.amount) as paid_amount,
    sum(pay.principal_portion) as principal_paid,
    sum(pay.profit_portion) as profit_paid
  from public.payments pay
  where pay.loan_id = l.id and pay.status = 'active'
) p on true
left join lateral (
  select
    count(*) filter (where inst.status = 'paid') as paid_installments,
    count(*) filter (where inst.status in ('pending', 'partial')) as pending_installments,
    count(*) filter (
      where inst.status in ('pending', 'partial') and inst.due_date < current_date
    ) as overdue_installments,
    count(*) filter (
      where inst.status in ('pending', 'partial') and inst.due_date <= current_date
    ) as due_installments,
    min(inst.due_date) filter (where inst.status in ('pending', 'partial')) as next_due_date
  from public.installments inst
  where inst.loan_id = l.id
) i on true;

create view public.v_installments with (security_invoker = true) as
select
  i.*,
  (i.amount - i.paid_amount)::numeric(14,2) as balance,
  case
    when i.status = 'paid' then 'paid'
    when i.status = 'settled' then 'settled'
    when l.status = 'settled' then 'settled'
    when i.due_date < (
      (now() at time zone coalesce(
        (select timezone from public.business_settings where id = 1),
        'America/Santo_Domingo'
      ))::date
    ) then 'late'
    when i.status = 'partial' then 'partial'
    else 'pending'
  end::text as effective_status,
  l.loan_number,
  l.client_id,
  c.full_name as client_name,
  c.phone as client_phone,
  l.collector_id,
  u.full_name as collector_name,
  l.status as loan_status,
  l.total_debt
from public.installments i
join public.loans l on l.id = i.loan_id
join public.clients c on c.id = l.client_id
left join public.users u on u.id = l.collector_id;

create view public.v_payments with (security_invoker = true) as
select
  p.*,
  l.client_id,
  c.full_name as client_name,
  c.phone as client_phone,
  c.code as client_code,
  l.loan_number,
  l.capital as loan_capital,
  l.profit_amount as loan_profit,
  l.total_debt as loan_total_debt,
  l.status as loan_status,
  i.number as installment_number,
  i.due_date,
  u.full_name as collector_name
from public.payments p
join public.loans l on l.id = p.loan_id
join public.clients c on c.id = l.client_id
join public.installments i on i.id = p.installment_id
left join public.users u on u.id = p.collector_id;

create view public.v_renewals with (security_invoker = true) as
select
  r.*,
  ol.loan_number as original_loan_number,
  nl.loan_number as new_loan_number,
  ol.client_id,
  c.full_name as client_name,
  c.code as client_code,
  u.full_name as created_by_name
from public.renewals r
join public.loans ol on ol.id = r.original_loan_id
join public.loans nl on nl.id = r.new_loan_id
join public.clients c on c.id = ol.client_id
left join public.users u on u.id = r.created_by;

create view public.v_cash_movements with (security_invoker = true) as
select
  m.*,
  u.full_name as created_by_name
from public.cash_movements m
left join public.users u on u.id = m.created_by;
