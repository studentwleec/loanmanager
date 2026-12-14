-- ===========================================================================
-- LoanManager Pro - 0002 Lógica de negocio transaccional
--
-- Toda operación que toca dinero se ejecuta dentro de una función PL/pgSQL:
-- una sola transacción atómica, con validaciones de permisos en el servidor
-- de base de datos. El cliente nunca escribe directamente en las tablas
-- financieras.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Helpers de autorización y auditoría
-- ---------------------------------------------------------------------------
create or replace function public.current_role_code()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.code
  from public.users u
  join public.roles r on r.id = u.role_id
  where u.id = auth.uid()
    and u.status = 'active';
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.current_role_code() = 'admin', false);
$$;

create or replace function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'No tienes permisos de administrador para esta operación.'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function public.log_audit(
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_details jsonb default null
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_details);
$$;

-- ---------------------------------------------------------------------------
-- Generación interna de cuotas
-- ---------------------------------------------------------------------------
create or replace function public.build_installments(
  p_loan_id uuid,
  p_total numeric,
  p_count smallint,
  p_first_due_date date,
  p_frequency public.frequency
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_total_cents bigint;
  v_base bigint;
  v_remainder int;
  v_amount bigint;
  v_due date;
  i int;
begin
  v_total_cents := (p_total * 100)::bigint;
  v_base := v_total_cents / p_count;
  v_remainder := (v_total_cents % p_count)::int;

  for i in 1..p_count loop
    v_amount := v_base + case when i <= v_remainder then 1 else 0 end;
    v_due := case p_frequency
      when 'weekly' then p_first_due_date + ((i - 1) * 7)
      when 'biweekly' then p_first_due_date + ((i - 1) * 14)
      else (p_first_due_date + make_interval(months => i - 1))::date
    end;

    insert into public.installments (loan_id, number, due_date, amount, status)
    values (p_loan_id, i, v_due, v_amount::numeric / 100, 'pending');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Crear préstamo
-- ---------------------------------------------------------------------------
create or replace function public.create_loan(
  p_client_id uuid,
  p_capital numeric,
  p_start_date date,
  p_first_due_date date,
  p_contract_rate numeric,
  p_profit_rate numeric,
  p_installments smallint,
  p_frequency public.frequency,
  p_collector_id uuid default null,
  p_notes text default null
)
returns public.loans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_loan public.loans;
  v_client public.clients;
  v_contract numeric(14,2);
  v_profit numeric(14,2);
  v_total numeric(14,2);
  v_disbursed numeric(14,2);
  v_base_cents bigint;
  v_prefix text;
  v_number text;
  v_collector uuid;
begin
  perform public.require_admin();

  select * into v_client from public.clients where id = p_client_id;
  if not found then
    raise exception 'El cliente no existe.' using errcode = 'P0002';
  end if;
  if v_client.status <> 'active' then
    raise exception 'El cliente está inactivo.' using errcode = 'P0001';
  end if;

  if p_capital is null or p_capital < 1 then
    raise exception 'El capital debe ser mayor o igual a 1.00.' using errcode = '22023';
  end if;
  if p_capital > 999999999.99 then
    raise exception 'El capital excede el máximo permitido.' using errcode = '22003';
  end if;
  if p_installments is null or p_installments < 1 or p_installments > 60 then
    raise exception 'El número de cuotas debe estar entre 1 y 60.' using errcode = '22023';
  end if;
  if p_contract_rate is null or p_contract_rate < 0 or p_contract_rate >= 1 then
    raise exception 'El porcentaje contractual no es válido.' using errcode = '22023';
  end if;
  if p_profit_rate is null or p_profit_rate < 0 or p_profit_rate > 5 then
    raise exception 'El porcentaje de ganancia no es válido.' using errcode = '22023';
  end if;
  if p_start_date is null or p_first_due_date is null or p_first_due_date < p_start_date then
    raise exception 'Las fechas del préstamo no son válidas.' using errcode = '22023';
  end if;
  if p_frequency is null then
    raise exception 'La frecuencia es obligatoria.' using errcode = '22023';
  end if;

  v_collector := coalesce(p_collector_id, v_client.collector_id);
  if v_collector is not null then
    perform 1
    from public.users u
    join public.roles r on r.id = u.role_id
    where u.id = v_collector and u.status = 'active' and r.code = 'collector';
    if not found then
      raise exception 'El cobrador asignado no es válido.' using errcode = '22023';
    end if;
  end if;

  v_contract := round(p_capital * p_contract_rate, 2);
  v_profit := round(p_capital * p_profit_rate, 2);
  v_total := p_capital + v_profit;
  v_disbursed := p_capital - v_contract;

  if v_disbursed < 0 then
    raise exception 'El contrato no puede superar el capital.' using errcode = '22023';
  end if;

  select loan_prefix into v_prefix from public.business_settings where id = 1;
  v_prefix := coalesce(v_prefix, 'P');
  v_number := v_prefix || '-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.loan_number_seq')::text, 5, '0');

  v_base_cents := ((v_total * 100)::bigint) / p_installments;

  insert into public.loans (
    loan_number, client_id, collector_id, capital, contract_rate, profit_rate,
    contract_amount, profit_amount, total_debt, disbursed_amount,
    installment_amount, installments_count, frequency, start_date,
    first_due_date, status, notes, created_by
  ) values (
    v_number, p_client_id, v_collector, p_capital, p_contract_rate, p_profit_rate,
    v_contract, v_profit, v_total, v_disbursed,
    v_base_cents::numeric / 100, p_installments, p_frequency, p_start_date,
    p_first_due_date, 'active', nullif(btrim(coalesce(p_notes, '')), ''), auth.uid()
  )
  returning * into v_loan;

  perform public.build_installments(
    v_loan.id, v_total, p_installments, p_first_due_date, p_frequency
  );

  insert into public.cash_movements (
    type, direction, amount, capital_portion, description,
    reference_type, reference_id, created_by
  ) values (
    'disbursement', 'out', v_disbursed, v_disbursed,
    'Desembolso del préstamo ' || v_number,
    'loan', v_loan.id, auth.uid()
  );

  if v_contract > 0 then
    insert into public.cash_movements (
      type, direction, amount, contract_portion, description,
      reference_type, reference_id, created_by
    ) values (
      'contract_income', 'none', v_contract, v_contract,
      'Contrato descontado del préstamo ' || v_number,
      'loan', v_loan.id, auth.uid()
    );
  end if;

  perform public.log_audit(
    'loan.created', 'loan', v_loan.id::text,
    jsonb_build_object(
      'loan_number', v_number,
      'client_id', p_client_id,
      'capital', v_loan.capital,
      'contract', v_loan.contract_amount,
      'profit', v_loan.profit_amount,
      'total_debt', v_loan.total_debt,
      'disbursed', v_loan.disbursed_amount,
      'installments', p_installments
    )
  );

  return v_loan;
end;
$$;

-- ---------------------------------------------------------------------------
-- Registrar pago
-- ---------------------------------------------------------------------------
create or replace function public.register_payment(
  p_installment_id uuid,
  p_amount numeric,
  p_method public.payment_method,
  p_notes text,
  p_idempotency_key text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inst public.installments;
  v_loan public.loans;
  v_payment public.payments;
  v_existing public.payments;
  v_role text;
  v_principal_paid numeric(14,2);
  v_profit_paid numeric(14,2);
  v_loan_paid numeric(14,2);
  v_remaining_principal numeric(14,2);
  v_remaining_profit numeric(14,2);
  v_remaining_total numeric(14,2);
  v_principal numeric(14,2);
  v_profit numeric(14,2);
  v_new_paid numeric(14,2);
  v_new_status public.installment_status;
  v_balance_after numeric(14,2);
  v_receipt bigint;
  v_prefix text;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '28000';
  end if;
  v_role := public.current_role_code();
  if v_role is null then
    raise exception 'Tu usuario está inactivo o no tiene rol.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'La clave de idempotencia no es válida.' using errcode = '22023';
  end if;

  select * into v_existing
  from public.payments
  where idempotency_key = p_idempotency_key;
  if found then
    return v_existing;
  end if;

  select * into v_inst
  from public.installments
  where id = p_installment_id
  for update;
  if not found then
    raise exception 'La cuota no existe.' using errcode = 'P0002';
  end if;

  select * into v_loan
  from public.loans
  where id = v_inst.loan_id
  for update;

  if v_role <> 'admin' and (v_loan.collector_id is null or v_loan.collector_id <> auth.uid()) then
    raise exception 'No tienes acceso a este préstamo.' using errcode = '42501';
  end if;

  if v_loan.status <> 'active' then
    raise exception 'El préstamo no está activo y no admite pagos.' using errcode = 'P0001';
  end if;
  if v_inst.status = 'settled' then
    raise exception 'La cuota fue refinanciada en una renovación.' using errcode = 'P0001';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto del pago debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_amount > (v_inst.amount - v_inst.paid_amount) then
    raise exception 'El monto supera el balance de la cuota seleccionada.' using errcode = '22023';
  end if;

  select
    coalesce(sum(principal_portion), 0),
    coalesce(sum(profit_portion), 0),
    coalesce(sum(amount), 0)
  into v_principal_paid, v_profit_paid, v_loan_paid
  from public.payments
  where loan_id = v_loan.id and status = 'active';

  v_remaining_principal := v_loan.capital - v_principal_paid;
  v_remaining_profit := v_loan.profit_amount - v_profit_paid;
  v_remaining_total := v_remaining_principal + v_remaining_profit;

  if p_amount > v_remaining_total then
    raise exception 'El monto supera el balance pendiente del préstamo.' using errcode = '22023';
  end if;

  if p_amount = v_remaining_total then
    v_principal := v_remaining_principal;
    v_profit := v_remaining_profit;
  else
    v_principal := round(p_amount * v_loan.capital / v_loan.total_debt, 2);
    if v_principal > v_remaining_principal then
      v_principal := v_remaining_principal;
    end if;
    if v_principal > p_amount then
      v_principal := p_amount;
    end if;
    v_profit := p_amount - v_principal;
    if v_profit > v_remaining_profit then
      v_profit := v_remaining_profit;
      v_principal := p_amount - v_profit;
    end if;
  end if;

  v_balance_after := v_loan.total_debt - (v_loan_paid + p_amount);
  v_new_paid := v_inst.paid_amount + p_amount;
  v_new_status := case
    when v_new_paid >= v_inst.amount then 'paid'::public.installment_status
    when v_new_paid > 0 then 'partial'::public.installment_status
    else 'pending'::public.installment_status
  end;

  select receipt_prefix into v_prefix from public.business_settings where id = 1;
  v_prefix := coalesce(v_prefix, 'REC');
  v_receipt := nextval('public.receipt_number_seq');
  v_code := v_prefix || '-' || to_char(now(), 'YYYY') || '-' ||
    lpad(v_receipt::text, 6, '0');

  begin
    insert into public.payments (
      payment_code, receipt_number, loan_id, installment_id, amount,
      principal_portion, profit_portion, balance_after, method, notes,
      collector_id, created_by, idempotency_key, status
    ) values (
      v_code, v_receipt, v_loan.id, v_inst.id, p_amount,
      v_principal, v_profit, v_balance_after, p_method,
      nullif(btrim(coalesce(p_notes, '')), ''),
      auth.uid(), auth.uid(), p_idempotency_key, 'active'
    )
    returning * into v_payment;

    update public.installments
    set paid_amount = v_new_paid, status = v_new_status
    where id = v_inst.id;

    update public.loans
    set status = case when v_balance_after = 0 then 'paid'::public.loan_status else status end,
        paid_at = case when v_balance_after = 0 then now() else paid_at end
    where id = v_loan.id;

    insert into public.cash_movements (
      type, direction, amount, capital_portion, profit_portion, description,
      reference_type, reference_id, created_by
    ) values (
      'payment', 'in', p_amount, v_principal, v_profit,
      'Cobro de cuota ' || v_inst.number || ' del préstamo ' || v_loan.loan_number,
      'payment', v_payment.id, auth.uid()
    );
  exception
    when unique_violation then
      select * into v_existing
      from public.payments
      where idempotency_key = p_idempotency_key;
      if found then
        return v_existing;
      end if;
      raise;
  end;

  perform public.log_audit(
    'payment.created', 'payment', v_payment.id::text,
    jsonb_build_object(
      'payment_code', v_code,
      'loan_id', v_loan.id,
      'loan_number', v_loan.loan_number,
      'installment_number', v_inst.number,
      'amount', p_amount,
      'principal', v_principal,
      'profit', v_profit,
      'method', p_method
    )
  );

  return v_payment;
end;
$$;

-- ---------------------------------------------------------------------------
-- Anular pago (solo administrador, con motivo y auditoría)
-- ---------------------------------------------------------------------------
create or replace function public.void_payment(
  p_payment_id uuid,
  p_reason text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_inst public.installments;
  v_loan public.loans;
  v_new_paid numeric(14,2);
  v_new_status public.installment_status;
begin
  perform public.require_admin();

  if p_reason is null or length(btrim(p_reason)) < 5 then
    raise exception 'Debes indicar un motivo de anulación (mínimo 5 caracteres).'
      using errcode = '22023';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'El pago no existe.' using errcode = 'P0002';
  end if;
  if v_payment.status = 'voided' then
    raise exception 'El pago ya fue anulado.' using errcode = 'P0001';
  end if;

  select * into v_loan from public.loans where id = v_payment.loan_id for update;
  if v_loan.status = 'settled' then
    raise exception 'No se puede anular un pago de un préstamo ya renovado.'
      using errcode = 'P0001';
  end if;

  select * into v_inst from public.installments where id = v_payment.installment_id for update;

  v_new_paid := v_inst.paid_amount - v_payment.amount;
  v_new_status := case
    when v_new_paid >= v_inst.amount then 'paid'::public.installment_status
    when v_new_paid > 0 then 'partial'::public.installment_status
    else 'pending'::public.installment_status
  end;

  update public.installments
  set paid_amount = v_new_paid, status = v_new_status
  where id = v_inst.id;

  update public.loans
  set status = 'active', paid_at = null
  where id = v_loan.id and status = 'paid';

  update public.payments
  set status = 'voided', voided_at = now(), voided_by = auth.uid(),
      void_reason = btrim(p_reason)
  where id = v_payment.id
  returning * into v_payment;

  insert into public.cash_movements (
    type, direction, amount, capital_portion, profit_portion, description,
    reference_type, reference_id, created_by
  ) values (
    'payment_void', 'out', v_payment.amount, v_payment.principal_portion,
    v_payment.profit_portion,
    'Anulación del pago ' || v_payment.payment_code || ': ' || btrim(p_reason),
    'payment', v_payment.id, auth.uid()
  );

  perform public.log_audit(
    'payment.voided', 'payment', v_payment.id::text,
    jsonb_build_object(
      'payment_code', v_payment.payment_code,
      'amount', v_payment.amount,
      'reason', btrim(p_reason),
      'loan_id', v_payment.loan_id
    )
  );

  return v_payment;
end;
$$;

-- ---------------------------------------------------------------------------
-- Renovar préstamo
-- ---------------------------------------------------------------------------
create or replace function public.renew_loan(
  p_loan_id uuid,
  p_new_capital numeric,
  p_first_due_date date,
  p_notes text default null
)
returns public.loans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.loans;
  v_new public.loans;
  v_settings public.business_settings;
  v_paid_installments int;
  v_principal_paid numeric(14,2);
  v_profit_paid numeric(14,2);
  v_remaining_principal numeric(14,2);
  v_remaining_profit numeric(14,2);
  v_balance numeric(14,2);
  v_contract numeric(14,2);
  v_profit numeric(14,2);
  v_total numeric(14,2);
  v_disbursed numeric(14,2);
  v_prefix text;
  v_number text;
  v_base_cents bigint;
begin
  perform public.require_admin();

  select * into v_old from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'El préstamo no existe.' using errcode = 'P0002';
  end if;
  if v_old.status = 'settled' then
    raise exception 'Este préstamo ya fue renovado.' using errcode = 'P0001';
  end if;
  if v_old.status <> 'active' then
    raise exception 'Solo se pueden renovar préstamos activos.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.renewals r where r.original_loan_id = v_old.id) then
    raise exception 'Ya existe una renovación para este préstamo.' using errcode = 'P0001';
  end if;

  select * into v_settings from public.business_settings where id = 1;
  if not found then
    raise exception 'Falta la configuración del negocio.' using errcode = 'P0001';
  end if;

  select count(*) into v_paid_installments
  from public.installments
  where loan_id = v_old.id and status = 'paid';

  if v_paid_installments < v_settings.renewal_min_paid_installments then
    raise exception
      'La renovación requiere al menos % cuotas pagadas (tiene %).',
      v_settings.renewal_min_paid_installments, v_paid_installments
      using errcode = 'P0001';
  end if;

  select
    coalesce(sum(principal_portion), 0),
    coalesce(sum(profit_portion), 0)
  into v_principal_paid, v_profit_paid
  from public.payments
  where loan_id = v_old.id and status = 'active';

  v_remaining_principal := v_old.capital - v_principal_paid;
  v_remaining_profit := v_old.profit_amount - v_profit_paid;
  v_balance := v_remaining_principal + v_remaining_profit;

  if v_balance <= 0 then
    raise exception 'El préstamo no tiene balance pendiente.' using errcode = 'P0001';
  end if;

  if p_new_capital is null or p_new_capital <= 0 then
    raise exception 'El nuevo capital debe ser mayor que cero.' using errcode = '22023';
  end if;

  v_contract := round(p_new_capital * v_settings.contract_rate, 2);
  v_profit := round(p_new_capital * v_settings.profit_rate, 2);
  v_total := p_new_capital + v_profit;
  v_disbursed := p_new_capital - v_balance - v_contract;

  if v_disbursed < 0 then
    raise exception
      'El nuevo capital no cubre el saldo anterior y el contrato descontado.'
      using errcode = '22023';
  end if;

  if p_first_due_date is null or p_first_due_date < current_date then
    raise exception 'La primera fecha de pago de la renovación no es válida.'
      using errcode = '22023';
  end if;

  select loan_prefix into v_prefix from public.business_settings where id = 1;
  v_prefix := coalesce(v_prefix, 'P');
  v_number := v_prefix || '-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.loan_number_seq')::text, 5, '0');

  v_base_cents := ((v_total * 100)::bigint) / v_settings.default_installments;

  insert into public.loans (
    loan_number, client_id, collector_id, parent_loan_id, capital,
    contract_rate, profit_rate, contract_amount, profit_amount, total_debt,
    disbursed_amount, installment_amount, installments_count, frequency,
    start_date, first_due_date, status, notes, created_by
  ) values (
    v_number, v_old.client_id, v_old.collector_id, v_old.id, p_new_capital,
    v_settings.contract_rate, v_settings.profit_rate, v_contract, v_profit,
    v_total, v_disbursed, v_base_cents::numeric / 100,
    v_settings.default_installments, v_settings.default_frequency,
    current_date, p_first_due_date, 'active',
    nullif(btrim(coalesce(p_notes, '')), ''), auth.uid()
  )
  returning * into v_new;

  perform public.build_installments(
    v_new.id, v_total, v_settings.default_installments,
    p_first_due_date, v_settings.default_frequency
  );

  update public.loans
  set status = 'settled', settled_at = now(), settled_balance = v_balance
  where id = v_old.id;

  update public.installments
  set status = 'settled'
  where loan_id = v_old.id and status in ('pending', 'partial');

  insert into public.renewals (
    original_loan_id, new_loan_id, previous_balance, new_capital,
    new_contract, new_profit, new_total, new_disbursement, notes, created_by
  ) values (
    v_old.id, v_new.id, v_balance, p_new_capital, v_contract, v_profit,
    v_total, v_disbursed, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid()
  );

  insert into public.cash_movements (
    type, direction, amount, capital_portion, profit_portion, description,
    reference_type, reference_id, created_by
  ) values (
    'renewal_settlement', 'none', v_balance, v_remaining_principal,
    v_remaining_profit,
    'Saldos absorbidos por la renovación del préstamo ' || v_old.loan_number,
    'loan', v_old.id, auth.uid()
  );

  insert into public.cash_movements (
    type, direction, amount, capital_portion, description,
    reference_type, reference_id, created_by
  ) values (
    'disbursement', 'out', v_disbursed, v_disbursed,
    'Desembolso de renovación ' || v_number,
    'loan', v_new.id, auth.uid()
  );

  if v_contract > 0 then
    insert into public.cash_movements (
      type, direction, amount, contract_portion, description,
      reference_type, reference_id, created_by
    ) values (
      'contract_income', 'none', v_contract, v_contract,
      'Contrato descontado de la renovación ' || v_number,
      'loan', v_new.id, auth.uid()
    );
  end if;

  perform public.log_audit(
    'renewal.created', 'loan', v_new.id::text,
    jsonb_build_object(
      'original_loan_id', v_old.id,
      'original_loan_number', v_old.loan_number,
      'new_loan_number', v_number,
      'previous_balance', v_balance,
      'new_capital', p_new_capital,
      'new_total', v_total,
      'new_disbursement', v_disbursed,
      'paid_installments', v_paid_installments
    )
  );

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Gastos, ingresos y aportes
-- ---------------------------------------------------------------------------
create or replace function public.create_expense(
  p_expense_date date,
  p_category text,
  p_description text,
  p_amount numeric,
  p_method public.payment_method default 'cash'
)
returns public.expenses
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_expense public.expenses;
begin
  perform public.require_admin();

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto del gasto debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_category is null or length(btrim(p_category)) = 0 then
    raise exception 'La categoría es obligatoria.' using errcode = '22023';
  end if;
  if p_description is null or length(btrim(p_description)) < 3 then
    raise exception 'La descripción del gasto es obligatoria.' using errcode = '22023';
  end if;

  insert into public.expenses (expense_date, category, description, amount, method, created_by)
  values (coalesce(p_expense_date, current_date), btrim(p_category), btrim(p_description),
          p_amount, coalesce(p_method, 'cash'), auth.uid())
  returning * into v_expense;

  insert into public.cash_movements (
    type, direction, amount, description, reference_type, reference_id, created_by
  ) values (
    'expense', 'out', p_amount,
    'Gasto: ' || btrim(p_description),
    'expense', v_expense.id, auth.uid()
  );

  perform public.log_audit(
    'expense.created', 'expense', v_expense.id::text,
    jsonb_build_object(
      'category', v_expense.category,
      'description', v_expense.description,
      'amount', v_expense.amount
    )
  );

  return v_expense;
end;
$$;

create or replace function public.void_expense(
  p_expense_id uuid,
  p_reason text
)
returns public.expenses
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_expense public.expenses;
begin
  perform public.require_admin();

  if p_reason is null or length(btrim(p_reason)) < 5 then
    raise exception 'Debes indicar un motivo de anulación (mínimo 5 caracteres).'
      using errcode = '22023';
  end if;

  select * into v_expense from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'El gasto no existe.' using errcode = 'P0002';
  end if;
  if v_expense.voided_at is not null then
    raise exception 'El gasto ya fue anulado.' using errcode = 'P0001';
  end if;

  update public.expenses
  set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason)
  where id = p_expense_id
  returning * into v_expense;

  insert into public.cash_movements (
    type, direction, amount, description, reference_type, reference_id, created_by
  ) values (
    'adjustment', 'in', v_expense.amount,
    'Anulación de gasto: ' || btrim(p_reason),
    'expense', v_expense.id, auth.uid()
  );

  perform public.log_audit(
    'expense.voided', 'expense', v_expense.id::text,
    jsonb_build_object('amount', v_expense.amount, 'reason', btrim(p_reason))
  );

  return v_expense;
end;
$$;

create or replace function public.register_income(
  p_movement_date date,
  p_type public.movement_type,
  p_description text,
  p_amount numeric
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id bigint;
begin
  perform public.require_admin();

  if p_type not in ('capital_injection', 'other_income') then
    raise exception 'Tipo de ingreso no permitido.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_description is null or length(btrim(p_description)) < 3 then
    raise exception 'La descripción es obligatoria.' using errcode = '22023';
  end if;

  insert into public.cash_movements (
    movement_date, type, direction, amount, description, created_by
  ) values (
    coalesce(p_movement_date, current_date)::timestamptz, p_type, 'in', p_amount,
    btrim(p_description), auth.uid()
  )
  returning id into v_id;

  perform public.log_audit(
    'income.created', 'cash_movement', v_id::text,
    jsonb_build_object('type', p_type, 'amount', p_amount, 'description', btrim(p_description))
  );

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Métricas del dashboard
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_metrics()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.current_role_code();
  v_scope uuid;
  v_tz text;
  v_today date;
  v_month_start date;
  v_cash numeric := 0;
  v_expenses_month numeric := 0;
  v_active_loans bigint := 0;
  v_capital_outstanding numeric := 0;
  v_capital_disbursed numeric := 0;
  v_pending_money numeric := 0;
  v_profit_projected numeric := 0;
  v_capital_recovered numeric := 0;
  v_profit_collected numeric := 0;
  v_contract_income numeric := 0;
  v_total_clients bigint := 0;
  v_pending_installments bigint := 0;
  v_overdue_installments bigint := 0;
  v_overdue_amount numeric := 0;
  v_due_today_count bigint := 0;
  v_due_today_amount numeric := 0;
  v_collected_today numeric := 0;
  v_collected_month numeric := 0;
  v_renewals_available bigint := 0;
  v_min_renewal smallint := 8;
begin
  if auth.uid() is null or v_role is null then
    raise exception 'No autenticado.' using errcode = '28000';
  end if;

  v_scope := case when v_role = 'admin' then null else auth.uid() end;

  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');
  v_today := (now() at time zone v_tz)::date;
  v_month_start := date_trunc('month', v_today)::date;

  select coalesce(renewal_min_paid_installments, 8)
  into v_min_renewal
  from public.business_settings where id = 1;

  if v_role = 'admin' then
    select coalesce(sum(case direction
      when 'in' then amount
      when 'out' then -amount
      else 0 end), 0)
    into v_cash
    from public.cash_movements;

    select coalesce(sum(amount), 0)
    into v_expenses_month
    from public.expenses
    where voided_at is null
      and expense_date >= v_month_start
      and expense_date <= v_today;
  end if;

  select
    count(*),
    coalesce(sum(l.capital - coalesce(pp.principal_paid, 0)), 0),
    coalesce(sum(l.disbursed_amount), 0),
    coalesce(sum(l.total_debt - coalesce(pp.paid, 0)), 0),
    coalesce(sum(l.profit_amount - coalesce(pp.profit_paid, 0)), 0)
  into v_active_loans, v_capital_outstanding, v_capital_disbursed,
       v_pending_money, v_profit_projected
  from public.loans l
  left join lateral (
    select
      sum(p.principal_portion) as principal_paid,
      sum(p.profit_portion) as profit_paid,
      sum(p.amount) as paid
    from public.payments p
    where p.loan_id = l.id and p.status = 'active'
  ) pp on true
  where l.status = 'active'
    and (v_scope is null or l.collector_id = v_scope);

  select
    coalesce(sum(p.principal_portion), 0),
    coalesce(sum(p.profit_portion), 0)
  into v_capital_recovered, v_profit_collected
  from public.payments p
  join public.loans l on l.id = p.loan_id
  where p.status = 'active'
    and (v_scope is null or l.collector_id = v_scope);

  select
    v_capital_recovered + coalesce(sum(m.capital_portion), 0),
    v_profit_collected + coalesce(sum(m.profit_portion), 0)
  into v_capital_recovered, v_profit_collected
  from public.cash_movements m
  join public.loans l on m.reference_type = 'loan' and l.id = m.reference_id
  where m.type = 'renewal_settlement'
    and (v_scope is null or l.collector_id = v_scope);

  select coalesce(sum(contract_amount), 0)
  into v_contract_income
  from public.loans l
  where l.status <> 'cancelled'
    and (v_scope is null or l.collector_id = v_scope);

  select count(*)
  into v_total_clients
  from public.clients c
  where c.status = 'active'
    and (
      v_scope is null
      or c.collector_id = v_scope
      or exists (
        select 1 from public.loans l
        where l.client_id = c.id and l.collector_id = v_scope
      )
    );

  select
    count(*) filter (where i.status in ('pending', 'partial')),
    count(*) filter (where i.status in ('pending', 'partial') and i.due_date < v_today),
    coalesce(sum(i.amount - i.paid_amount) filter (
      where i.status in ('pending', 'partial') and i.due_date < v_today
    ), 0),
    count(*) filter (where i.status in ('pending', 'partial') and i.due_date = v_today),
    coalesce(sum(i.amount - i.paid_amount) filter (
      where i.status in ('pending', 'partial') and i.due_date = v_today
    ), 0)
  into v_pending_installments, v_overdue_installments, v_overdue_amount,
       v_due_today_count, v_due_today_amount
  from public.installments i
  join public.loans l on l.id = i.loan_id
  where l.status = 'active'
    and (v_scope is null or l.collector_id = v_scope);

  select
    coalesce(sum(p.amount) filter (
      where (p.paid_at at time zone v_tz)::date = v_today
    ), 0),
    coalesce(sum(p.amount) filter (
      where (p.paid_at at time zone v_tz)::date >= v_month_start
    ), 0)
  into v_collected_today, v_collected_month
  from public.payments p
  join public.loans l on l.id = p.loan_id
  where p.status = 'active'
    and (v_scope is null or l.collector_id = v_scope);

  select count(*)
  into v_renewals_available
  from public.loans l
  where l.status = 'active'
    and (v_scope is null or l.collector_id = v_scope)
    and not exists (select 1 from public.renewals r where r.original_loan_id = l.id)
    and (
      select count(*) from public.installments i
      where i.loan_id = l.id and i.status = 'paid'
    ) >= v_min_renewal
    and l.total_debt > coalesce((
      select sum(p.amount) from public.payments p
      where p.loan_id = l.id and p.status = 'active'
    ), 0);

  return jsonb_build_object(
    'cash_balance', v_cash,
    'capital_outstanding', v_capital_outstanding,
    'capital_disbursed', v_capital_disbursed,
    'capital_recovered', v_capital_recovered,
    'profit_projected', v_profit_projected,
    'profit_collected', v_profit_collected,
    'contract_income', v_contract_income,
    'pending_money', v_pending_money,
    'active_loans', v_active_loans,
    'total_clients', v_total_clients,
    'pending_installments', v_pending_installments,
    'overdue_installments', v_overdue_installments,
    'overdue_amount', v_overdue_amount,
    'due_today_count', v_due_today_count,
    'due_today_amount', v_due_today_amount,
    'collected_today', v_collected_today,
    'collected_month', v_collected_month,
    'renewals_available', v_renewals_available,
    'expenses_month', v_expenses_month
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Series para gráficos
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_series(p_weeks int default 8)
returns table (
  week_start date,
  collected numeric,
  capital numeric,
  profit numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.current_role_code();
  v_scope uuid;
  v_tz text;
  v_weeks int;
begin
  if auth.uid() is null or v_role is null then
    raise exception 'No autenticado.' using errcode = '28000';
  end if;
  v_scope := case when v_role = 'admin' then null else auth.uid() end;
  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');
  v_weeks := greatest(1, least(coalesce(p_weeks, 8), 52));

  return query
  with weeks as (
    select generate_series(
      (date_trunc('week', (now() at time zone v_tz)::date)::date
        - ((v_weeks - 1) * 7)),
      date_trunc('week', (now() at time zone v_tz)::date)::date,
      interval '7 days'
    )::date as week_start
  )
  select
    w.week_start,
    coalesce(sum(p.amount), 0)::numeric as collected,
    coalesce(sum(p.principal_portion), 0)::numeric as capital,
    coalesce(sum(p.profit_portion), 0)::numeric as profit
  from weeks w
  left join public.payments p
    on p.status = 'active'
    and (p.paid_at at time zone v_tz)::date >= w.week_start
    and (p.paid_at at time zone v_tz)::date < w.week_start + 7
    and exists (
      select 1 from public.loans l
      where l.id = p.loan_id
        and (v_scope is null or l.collector_id = v_scope)
    )
  group by w.week_start
  order by w.week_start;
end;
$$;

create or replace function public.collections_by_day(p_days int default 7)
returns table (
  day date,
  amount numeric,
  count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.current_role_code();
  v_scope uuid;
  v_tz text;
  v_days int;
begin
  if auth.uid() is null or v_role is null then
    raise exception 'No autenticado.' using errcode = '28000';
  end if;
  v_scope := case when v_role = 'admin' then null else auth.uid() end;
  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');
  v_days := greatest(1, least(coalesce(p_days, 7), 90));

  return query
  with days as (
    select generate_series(
      (now() at time zone v_tz)::date - (v_days - 1),
      (now() at time zone v_tz)::date,
      interval '1 day'
    )::date as day
  )
  select
    d.day,
    coalesce(sum(p.amount), 0)::numeric as amount,
    count(p.id)::bigint as count
  from days d
  left join public.payments p
    on p.status = 'active'
    and (p.paid_at at time zone v_tz)::date = d.day
    and exists (
      select 1 from public.loans l
      where l.id = p.loan_id
        and (v_scope is null or l.collector_id = v_scope)
    )
  group by d.day
  order by d.day;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reportes (solo administrador)
-- ---------------------------------------------------------------------------
create or replace function public.report_payments(
  p_from date,
  p_to date,
  p_group text default 'day'
)
returns table (
  period text,
  payments_count bigint,
  total numeric,
  capital numeric,
  profit numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
begin
  perform public.require_admin();
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'El rango de fechas no es válido.' using errcode = '22023';
  end if;
  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');

  return query
  select
    case p_group
      when 'week' then to_char(date_trunc('week', (p.paid_at at time zone v_tz)::date), 'YYYY-MM-DD')
      when 'month' then to_char(date_trunc('month', (p.paid_at at time zone v_tz)::date), 'YYYY-MM')
      else to_char((p.paid_at at time zone v_tz)::date, 'YYYY-MM-DD')
    end as period,
    count(*)::bigint as payments_count,
    coalesce(sum(p.amount), 0)::numeric as total,
    coalesce(sum(p.principal_portion), 0)::numeric as capital,
    coalesce(sum(p.profit_portion), 0)::numeric as profit
  from public.payments p
  where p.status = 'active'
    and (p.paid_at at time zone v_tz)::date between p_from and p_to
  group by 1
  order by 1;
end;
$$;

create or replace function public.report_pnl(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
  v_result jsonb;
  v_expenses numeric;
begin
  perform public.require_admin();
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'El rango de fechas no es válido.' using errcode = '22023';
  end if;
  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');

  select coalesce(sum(e.amount), 0)
  into v_expenses
  from public.expenses e
  where e.voided_at is null
    and e.expense_date between p_from and p_to;

  select jsonb_build_object(
    'payments_collected', coalesce(sum(m.amount) filter (where m.type = 'payment'), 0)
      - coalesce(sum(m.amount) filter (where m.type = 'payment_void'), 0),
    'disbursements', coalesce(sum(m.amount) filter (where m.type = 'disbursement'), 0),
    'capital_recovered', coalesce(sum(m.capital_portion) filter (
      where m.type in ('payment', 'renewal_settlement')), 0)
      - coalesce(sum(m.capital_portion) filter (where m.type = 'payment_void'), 0),
    'profit_earned', coalesce(sum(m.profit_portion) filter (
      where m.type in ('payment', 'renewal_settlement')), 0)
      - coalesce(sum(m.profit_portion) filter (where m.type = 'payment_void'), 0),
    'contract_income', coalesce(sum(m.contract_portion) filter (
      where m.type = 'contract_income'), 0),
    'expenses', v_expenses,
    'other_income', coalesce(sum(m.amount) filter (where m.type = 'other_income'), 0),
    'capital_injections', coalesce(sum(m.amount) filter (
      where m.type = 'capital_injection'), 0),
    'cash_in', coalesce(sum(m.amount) filter (where m.direction = 'in'), 0),
    'cash_out', coalesce(sum(m.amount) filter (where m.direction = 'out'), 0),
    'net_cash', coalesce(sum(case m.direction
      when 'in' then m.amount
      when 'out' then -m.amount
      else 0 end), 0),
    'net_income', coalesce(sum(m.contract_portion) filter (
      where m.type = 'contract_income'), 0)
      + coalesce(sum(m.profit_portion) filter (
        where m.type in ('payment', 'renewal_settlement')), 0)
      - coalesce(sum(m.profit_portion) filter (where m.type = 'payment_void'), 0)
      + coalesce(sum(m.amount) filter (where m.type = 'other_income'), 0)
      - v_expenses
  )
  into v_result
  from public.cash_movements m
  where (m.movement_date at time zone v_tz)::date between p_from and p_to;

  return v_result;
end;
$$;

create or replace function public.report_expenses(p_from date, p_to date)
returns table (
  id uuid,
  expense_date date,
  category text,
  description text,
  amount numeric,
  method public.payment_method,
  created_by_name text,
  is_voided boolean,
  void_reason text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.require_admin();
  return query
  select e.id, e.expense_date, e.category, e.description, e.amount, e.method,
         u.full_name, (e.voided_at is not null), e.void_reason
  from public.expenses e
  left join public.users u on u.id = e.created_by
  where e.expense_date between p_from and p_to
  order by e.expense_date desc, e.created_at desc;
end;
$$;

create or replace function public.report_collectors(p_from date, p_to date)
returns table (
  collector_id uuid,
  collector_name text,
  payments_count bigint,
  collected numeric,
  profit numeric,
  active_loans bigint,
  pending_balance numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tz text;
begin
  perform public.require_admin();
  select timezone into v_tz from public.business_settings where id = 1;
  v_tz := coalesce(v_tz, 'America/Santo_Domingo');

  return query
  select
    u.id,
    u.full_name,
    coalesce(agg.payments_count, 0)::bigint,
    coalesce(agg.collected, 0)::numeric,
    coalesce(agg.profit, 0)::numeric,
    (
      select count(*) from public.loans l
      where l.collector_id = u.id and l.status = 'active'
    )::bigint,
    (
      select coalesce(sum(l.total_debt - coalesce((
        select sum(p.amount) from public.payments p
        where p.loan_id = l.id and p.status = 'active'
      ), 0)), 0)
      from public.loans l
      where l.collector_id = u.id and l.status = 'active'
    )::numeric
  from public.users u
  join public.roles r on r.id = u.role_id
  left join (
    select
      p.collector_id,
      count(*) as payments_count,
      sum(p.amount) as collected,
      sum(p.profit_portion) as profit
    from public.payments p
    where p.status = 'active'
      and (p.paid_at at time zone v_tz)::date between p_from and p_to
    group by p.collector_id
  ) agg on agg.collector_id = u.id
  where r.code in ('admin', 'collector') and u.status = 'active'
  order by coalesce(agg.collected, 0) desc, u.full_name;
end;
$$;
