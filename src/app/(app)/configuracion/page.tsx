import type { Metadata } from "next";
import { Calculator, ImageUp, Save } from "lucide-react";

import { updateSettingsAction } from "@/app/actions/settings";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data/settings";
import { FREQUENCIES } from "@/lib/constants";
import { rateToPercent } from "@/lib/finance/money";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Configuración" };

const TIMEZONES = [
  "America/Santo_Domingo",
  "America/New_York",
  "America/Mexico_City",
  "America/Bogota",
  "America/Lima",
  "America/Caracas",
  "America/Panama",
  "America/Puerto_Rico",
  "Europe/Madrid",
  "UTC",
];

const LOCALES = ["es-DO", "es-ES", "es-MX", "es-CO", "en-US"];

export default async function SettingsPage({ searchParams }: PageProps<"/configuracion">) {
  await requireAdmin();
  const [settings, params] = await Promise.all([getSettings(), searchParams]);
  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Configuración del negocio"
        description="Datos de la empresa, moneda, porcentajes por defecto, prefijos de códigos y recibo."
      />

      <Flash message={message} error={error} />

      <form action={updateSettingsAction} className="space-y-5">
        <div className="card card-pad space-y-5">
          <h2 className="section-title">Identidad y contacto</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="business_name" className="label">Nombre del negocio *</label>
              <input id="business_name" name="business_name" required minLength={2} defaultValue={settings.business_name} className="field" />
            </div>
            <div>
              <label htmlFor="legal_name" className="label">Razón social</label>
              <input id="legal_name" name="legal_name" defaultValue={settings.legal_name ?? ""} className="field" />
            </div>
            <div>
              <label htmlFor="business_phone" className="label">Teléfono</label>
              <input id="business_phone" name="business_phone" type="tel" defaultValue={settings.business_phone ?? ""} className="field" />
            </div>
            <div>
              <label htmlFor="business_address" className="label">Dirección</label>
              <input id="business_address" name="business_address" defaultValue={settings.business_address ?? ""} className="field" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="flex items-center gap-3">
              {settings.logo_url && !settings.logo_url.toLowerCase().endsWith(".svg") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.logo_url} alt="Logo" className="size-16 rounded-xl border border-slate-200 object-contain p-1" />
              ) : (
                <span className="grid size-16 place-items-center rounded-xl bg-slate-100 text-slate-400">
                  <ImageUp className="size-6" />
                </span>
              )}
            </div>
            <div>
              <label htmlFor="logo" className="label">Logo del negocio</label>
              <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="field file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700" />
              <p className="hint">PNG, JPG, WEBP o SVG · máximo 2 MB. Aparece en los recibos.</p>
              {settings.logo_url ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" name="remove_logo" value="1" className="size-3.5 rounded border-slate-300" />
                  Eliminar logo actual
                </label>
              ) : null}
            </div>
          </div>
        </div>

        <div className="card card-pad space-y-5">
          <h2 className="section-title">Moneda y región</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="currency_code" className="label">Código ISO *</label>
              <input id="currency_code" name="currency_code" required maxLength={3} defaultValue={settings.currency_code} className="field font-mono uppercase" />
              <p className="hint">Ej. DOP, USD, MXN.</p>
            </div>
            <div>
              <label htmlFor="currency_symbol" className="label">Símbolo *</label>
              <input id="currency_symbol" name="currency_symbol" required maxLength={6} defaultValue={settings.currency_symbol} className="field" />
            </div>
            <div>
              <label htmlFor="locale" className="label">Idioma / formato *</label>
              <select id="locale" name="locale" defaultValue={settings.locale} className="field">
                {[...new Set([settings.locale, ...LOCALES])].map((locale) => (
                  <option key={locale} value={locale}>{locale}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="timezone" className="label">Zona horaria *</label>
              <select id="timezone" name="timezone" defaultValue={settings.timezone} className="field">
                {[...new Set([settings.timezone, ...TIMEZONES])].map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="card card-pad space-y-5">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <Calculator className="size-4" />
            </span>
            <div>
              <h2 className="section-title">Valores por defecto de préstamos</h2>
              <p className="text-xs text-slate-500">Se usan al abrir el formulario de nuevo préstamo.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="contract_rate" className="label">Contrato descontado (%) *</label>
              <input id="contract_rate" name="contract_rate" inputMode="decimal" required defaultValue={rateToPercent(settings.contract_rate)} className="field font-mono" />
              <p className="hint">Ej. 10 = 10% del capital.</p>
            </div>
            <div>
              <label htmlFor="profit_rate" className="label">Ganancia (%) *</label>
              <input id="profit_rate" name="profit_rate" inputMode="decimal" required defaultValue={rateToPercent(settings.profit_rate)} className="field font-mono" />
              <p className="hint">Ej. 30 = 30% del capital.</p>
            </div>
            <div>
              <label htmlFor="default_installments" className="label">Cuotas por defecto *</label>
              <input id="default_installments" name="default_installments" type="number" min={1} max={60} required defaultValue={settings.default_installments} className="field font-mono" />
            </div>
            <div>
              <label htmlFor="default_frequency" className="label">Frecuencia por defecto *</label>
              <select id="default_frequency" name="default_frequency" defaultValue={settings.default_frequency} className="field">
                {FREQUENCIES.map((frequency) => (
                  <option key={frequency.value} value={frequency.value}>{frequency.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="renewal_min_paid_installments" className="label">Cuotas mínimas para renovar *</label>
              <input id="renewal_min_paid_installments" name="renewal_min_paid_installments" type="number" min={0} max={60} required defaultValue={settings.renewal_min_paid_installments} className="field font-mono" />
              <p className="hint">Por defecto 8 cuotas.</p>
            </div>
          </div>
        </div>

        <div className="card card-pad space-y-5">
          <h2 className="section-title">Códigos y recibo</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="client_prefix" className="label">Prefijo de cliente *</label>
              <input id="client_prefix" name="client_prefix" required maxLength={10} defaultValue={settings.client_prefix} className="field font-mono uppercase" />
              <p className="hint">Ej. CLI → CLI-00001</p>
            </div>
            <div>
              <label htmlFor="loan_prefix" className="label">Prefijo de préstamo *</label>
              <input id="loan_prefix" name="loan_prefix" required maxLength={10} defaultValue={settings.loan_prefix} className="field font-mono uppercase" />
              <p className="hint">Ej. P → P-2026-00001</p>
            </div>
            <div>
              <label htmlFor="receipt_prefix" className="label">Prefijo de recibo *</label>
              <input id="receipt_prefix" name="receipt_prefix" required maxLength={10} defaultValue={settings.receipt_prefix} className="field font-mono uppercase" />
              <p className="hint">Ej. REC → REC-2026-000001</p>
            </div>
          </div>
          <div>
            <label htmlFor="receipt_footer" className="label">Texto al pie del recibo *</label>
            <textarea id="receipt_footer" name="receipt_footer" rows={2} maxLength={300} required defaultValue={settings.receipt_footer} className="field resize-y" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Última actualización: {formatDateTime(settings.updated_at)}
          </p>
          <button type="submit" className="btn-primary">
            <Save className="size-4" /> Guardar configuración
          </button>
        </div>
      </form>

      <div className="card card-pad text-xs leading-relaxed text-slate-600">
        <p className="font-semibold text-navy-900">Reglas financieras del sistema</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>Contrato = capital × tasa de contrato, descontado del monto entregado.</li>
          <li>Ganancia = capital × tasa de ganancia; se reconoce al cobrar, no al crear el préstamo.</li>
          <li>Deuda total = capital + ganancia. Las cuotas se distribuyen al centavo.</li>
          <li>Los pagos pueden ser parciales; nunca se aceptan sobrepagos.</li>
          <li>No se aplican recargos automáticos por atraso.</li>
          <li>Los registros financieros no se eliminan: se anulan con motivo y auditoría.</li>
        </ul>
      </div>
    </div>
  );
}
