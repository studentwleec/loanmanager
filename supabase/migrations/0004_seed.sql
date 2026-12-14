-- ===========================================================================
-- LoanManager Pro - 0004 Datos iniciales
-- Solo datos de sistema (roles y configuración). No se insertan clientes,
-- préstamos ni pagos de ejemplo.
-- ===========================================================================

insert into public.roles (code, name, description) values
  ('admin', 'Administrador', 'Acceso completo al sistema, configuración y reportes.'),
  ('collector', 'Cobrador', 'Acceso a sus clientes y préstamos asignados, registro de pagos y recibos.')
on conflict (code) do nothing;

insert into public.business_settings (
  id, business_name, currency_code, currency_symbol, locale, timezone,
  contract_rate, profit_rate, default_installments, default_frequency,
  renewal_min_paid_installments, receipt_prefix, loan_prefix, client_prefix,
  receipt_footer, late_fee_enabled
) values (
  1, 'LoanManager Pro', 'DOP', 'RD$', 'es-DO', 'America/Santo_Domingo',
  0.10, 0.30, 10, 'weekly',
  8, 'REC', 'P', 'CLI',
  'Gracias por su pago. Conserve este recibo como comprobante.', false
)
on conflict (id) do nothing;
