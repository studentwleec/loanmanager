import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarDays,
  KeyRound,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import {
  changeOwnPasswordAction,
  updateOwnProfileAction,
} from "@/app/actions/settings";
import { PaymentStatusBadge } from "@/components/ui/badges";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data/settings";
import { listCollectorPayments } from "@/lib/data/payments";
import { money } from "@/lib/display";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDateTime, initials } from "@/lib/utils";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function ProfilePage({ searchParams }: PageProps<"/perfil">) {
  const [user, params, settings] = await Promise.all([
    requireUser(),
    searchParams,
    getSettings(),
  ]);

  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;
  const payments = await listCollectorPayments(user.id, 10);
  const collected = payments
    .filter((payment) => payment.status === "active")
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title="Mi perfil"
        description="Actualiza tus datos de contacto y tu contraseña de acceso."
      />

      <Flash message={message} error={error} />

      <div className="card card-pad">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid size-16 place-items-center rounded-2xl bg-navy-950 text-lg font-bold text-white">
            {initials(user.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold text-navy-900">{user.full_name}</p>
            <p className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3.5" /> {user.email}
              </span>
              {user.phone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3.5" /> {user.phone}
                </span>
              ) : null}
            </p>
          </div>
          <span className={user.role === "admin" ? "badge-navy" : "badge-info"}>
            <ShieldCheck className="mr-1 inline size-3" />
            {ROLE_LABEL[user.role] ?? user.role}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card card-pad">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <UserRound className="size-4" />
            </span>
            <h2 className="section-title">Datos personales</h2>
          </div>
          <form action={updateOwnProfileAction} className="mt-4 space-y-4">
            <div>
              <label htmlFor="full_name" className="label">
                Nombre completo <span className="text-red-500">*</span>
              </label>
              <input
                id="full_name"
                name="full_name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={user.full_name}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="email" className="label">
                Correo electrónico
              </label>
              <input id="email" value={user.email} disabled className="field bg-slate-50 text-slate-500" />
              <p className="hint">El correo solo puede cambiarlo un administrador.</p>
            </div>
            <div>
              <label htmlFor="phone" className="label">
                Teléfono
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                maxLength={30}
                defaultValue={user.phone ?? ""}
                className="field"
                placeholder="809-555-0000"
              />
            </div>
            <button type="submit" className="btn-primary">
              <Save className="size-4" /> Guardar cambios
            </button>
          </form>
        </div>

        <div className="space-y-4">
          <div className="card card-pad">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-amber-50 text-amber-700">
                <KeyRound className="size-4" />
              </span>
              <h2 className="section-title">Cambiar contraseña</h2>
            </div>
            <form action={changeOwnPasswordAction} className="mt-4 space-y-4">
              <div>
                <label htmlFor="password" className="label">
                  Nueva contraseña <span className="text-red-500">*</span>
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="field"
                  placeholder="Mínimo 8 caracteres"
                />
              </div>
              <div>
                <label htmlFor="confirm" className="label">
                  Confirmar contraseña <span className="text-red-500">*</span>
                </label>
                <input
                  id="confirm"
                  name="confirm"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="field"
                  placeholder="Repite la contraseña"
                />
              </div>
              <button type="submit" className="btn-secondary">
                <KeyRound className="size-4" /> Actualizar contraseña
              </button>
            </form>
          </div>

          <div className="card card-pad text-xs leading-relaxed text-slate-600">
            <p className="flex items-center gap-1.5 font-semibold text-navy-900">
              <BadgeCheck className="size-4 text-emerald-600" /> Seguridad de la cuenta
            </p>
            <p className="mt-1.5">
              Tu sesión se valida en el servidor en cada petición. Cierra sesión al
              usar equipos compartidos. No compartas tu contraseña.
            </p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="section-title">Mis cobros recientes</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Últimos pagos registrados a tu nombre · Total válido {money(collected, settings)}
            </p>
          </div>
          <Link href="/pagos" className="btn-secondary btn-sm">
            <CalendarDays className="size-4" /> Ver historial
          </Link>
        </div>

        {payments.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-5" />} title="Aún no has registrado cobros" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Recibo</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Préstamo</th>
                  <th className="text-right">Monto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <Link href={`/recibos/${payment.id}`} className="font-mono text-xs font-semibold text-brand-700">
                        {payment.payment_code}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(payment.paid_at)}</td>
                    <td className="text-sm text-navy-900">{payment.client_name}</td>
                    <td className="text-xs text-slate-600">{payment.loan_number}</td>
                    <td className="money text-right">{money(payment.amount, settings)}</td>
                    <td><PaymentStatusBadge status={payment.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
