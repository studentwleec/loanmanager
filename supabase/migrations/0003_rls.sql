-- ===========================================================================
-- LoanManager Pro - 0003 Seguridad a nivel de fila (RLS)
--
-- Defensa en profundidad:
--  * RLS en todas las tablas.
--  * Los cobradores solo ven sus clientes, préstamos, cuotas y pagos.
--  * Las tablas financieras NO tienen permisos de escritura directa para
--    usuarios autenticados: se modifican únicamente vía funciones PL/pgSQL
--    auditadas (SECURITY DEFINER) que validan el rol.
-- ===========================================================================

alter table public.roles enable row level security;
alter table public.users enable row level security;
alter table public.clients enable row level security;
alter table public.loans enable row level security;
alter table public.installments enable row level security;
alter table public.payments enable row level security;
alter table public.renewals enable row level security;
alter table public.expenses enable row level security;
alter table public.cash_movements enable row level security;
alter table public.audit_logs enable row level security;
alter table public.business_settings enable row level security;

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
create policy roles_select on public.roles
  for select to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Usuarios
-- ---------------------------------------------------------------------------
create policy users_select on public.users
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create policy clients_select on public.clients
  for select to authenticated
  using (
    public.is_admin()
    or collector_id = auth.uid()
    or exists (
      select 1 from public.loans l
      where l.client_id = clients.id and l.collector_id = auth.uid()
    )
  );

create policy clients_insert on public.clients
  for insert to authenticated
  with check (public.is_admin());

create policy clients_update on public.clients
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Préstamos
-- ---------------------------------------------------------------------------
create policy loans_select on public.loans
  for select to authenticated
  using (public.is_admin() or collector_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Cuotas
-- ---------------------------------------------------------------------------
create policy installments_select on public.installments
  for select to authenticated
  using (
    exists (
      select 1 from public.loans l
      where l.id = installments.loan_id
        and (public.is_admin() or l.collector_id = auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Pagos
-- ---------------------------------------------------------------------------
create policy payments_select on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or collector_id = auth.uid()
    or exists (
      select 1 from public.loans l
      where l.id = payments.loan_id and l.collector_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Renovaciones
-- ---------------------------------------------------------------------------
create policy renewals_select on public.renewals
  for select to authenticated
  using (
    exists (
      select 1 from public.loans l
      where l.id = renewals.original_loan_id
        and (public.is_admin() or l.collector_id = auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Gastos, caja y auditoría: solo administradores
-- ---------------------------------------------------------------------------
create policy expenses_select on public.expenses
  for select to authenticated
  using (public.is_admin());

create policy cash_movements_select on public.cash_movements
  for select to authenticated
  using (public.is_admin());

create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Configuración
-- ---------------------------------------------------------------------------
create policy business_settings_select on public.business_settings
  for select to authenticated
  using (true);

create policy business_settings_update on public.business_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to authenticated;
grant insert, update on public.clients to authenticated;
grant update on public.business_settings to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Los usuarios autenticados solo pueden ejecutar funciones; las escrituras
-- financieras pasan siempre por RPC auditadas.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema public to service_role;

-- El rol de servicio (solo servidor) necesita acceso completo para
-- administración de usuarios y tareas de mantenimiento.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
