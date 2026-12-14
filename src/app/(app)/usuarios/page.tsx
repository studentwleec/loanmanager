import type { Metadata } from "next";
import { KeyRound, ShieldCheck, UserPlus } from "lucide-react";

import {
  createUserAction,
  resetUserPasswordAction,
  updateUserAction,
} from "@/app/actions/users";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { listUsers } from "@/lib/data/settings";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsersPage({ searchParams }: PageProps<"/usuarios">) {
  const admin = await requireAdmin();
  const [users, params] = await Promise.all([listUsers(), searchParams]);
  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usuarios y roles"
        description="Crea cuentas para administradores y cobradores. No existe registro público."
      />

      <Flash message={message} error={error} />

      <div className="card card-pad">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
            <UserPlus className="size-4" />
          </span>
          <h2 className="section-title">Crear usuario</h2>
        </div>
        <form action={createUserAction} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-2">
            <label htmlFor="full_name" className="label">Nombre completo *</label>
            <input id="full_name" name="full_name" required minLength={2} className="field" placeholder="Ej. Ana Gómez" />
          </div>
          <div>
            <label htmlFor="email" className="label">Correo *</label>
            <input id="email" name="email" type="email" required className="field" placeholder="ana@negocio.com" />
          </div>
          <div>
            <label htmlFor="phone" className="label">Teléfono</label>
            <input id="phone" name="phone" type="tel" className="field" placeholder="809-555-0000" />
          </div>
          <div>
            <label htmlFor="role" className="label">Rol *</label>
            <select id="role" name="role" className="field" defaultValue="collector">
              <option value="collector">Cobrador</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
          <div className="xl:col-span-2">
            <label htmlFor="password" className="label">Contraseña inicial *</label>
            <input id="password" name="password" type="password" required minLength={8} className="field" placeholder="Mínimo 8 caracteres" autoComplete="new-password" />
          </div>
          <div className="flex items-end xl:col-span-3">
            <button type="submit" className="btn-primary">
              <UserPlus className="size-4" /> Crear usuario
            </button>
          </div>
        </form>
        <p className="hint mt-2">
          Requiere <code className="rounded bg-slate-100 px-1">SUPABASE_SERVICE_ROLE_KEY</code>.
          El usuario podrá cambiar su contraseña desde su perfil.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="section-title">Equipo ({users.length})</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Creado</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => (
                <tr key={item.id}>
                  <td>
                    <p className="font-medium text-navy-900">
                      {item.full_name}
                      {item.id === admin.id ? (
                        <span className="ml-2 badge-info">Tú</span>
                      ) : null}
                    </p>
                    {item.phone ? <p className="text-[11px] text-slate-400">{item.phone}</p> : null}
                  </td>
                  <td className="text-xs text-slate-600">{item.email}</td>
                  <td>
                    <span className={item.role_code === "admin" ? "badge-navy" : "badge-info"}>
                      {ROLE_LABEL[item.role_code] ?? item.role_code}
                    </span>
                  </td>
                  <td>
                    <span className={item.status === "active" ? "badge-success" : "badge-neutral"}>
                      {item.status === "active" ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-xs text-slate-500">{formatDate(item.created_at)}</td>
                  <td className="text-right">
                    <details className="group inline-block text-left">
                      <summary className="btn-secondary btn-sm cursor-pointer list-none">
                        Administrar
                      </summary>
                      <div className="mt-2 w-80 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-4 text-left shadow-card">
                        <form action={updateUserAction} className="space-y-2.5">
                          <input type="hidden" name="id" value={item.id} />
                          <div>
                            <label className="label" htmlFor={`name-${item.id}`}>Nombre</label>
                            <input id={`name-${item.id}`} name="full_name" defaultValue={item.full_name} required className="field py-2 text-xs" />
                          </div>
                          <div>
                            <label className="label" htmlFor={`phone-${item.id}`}>Teléfono</label>
                            <input id={`phone-${item.id}`} name="phone" defaultValue={item.phone ?? ""} className="field py-2 text-xs" />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="label" htmlFor={`role-${item.id}`}>Rol</label>
                              <select id={`role-${item.id}`} name="role" defaultValue={item.role_code} className="field py-2 text-xs">
                                <option value="collector">Cobrador</option>
                                <option value="admin">Administrador</option>
                              </select>
                            </div>
                            <div>
                              <label className="label" htmlFor={`status-${item.id}`}>Estado</label>
                              <select id={`status-${item.id}`} name="status" defaultValue={item.status} className="field py-2 text-xs">
                                <option value="active">Activo</option>
                                <option value="inactive">Inactivo</option>
                              </select>
                            </div>
                          </div>
                          <button type="submit" className="btn-primary btn-sm w-full">Guardar cambios</button>
                        </form>

                        <form action={resetUserPasswordAction} className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                          <input type="hidden" name="id" value={item.id} />
                          <label className="label" htmlFor={`pass-${item.id}`}>
                            <KeyRound className="mr-1 inline size-3" /> Restablecer contraseña
                          </label>
                          <input id={`pass-${item.id}`} name="password" type="password" minLength={8} required className="field py-2 text-xs" placeholder="Nueva contraseña" autoComplete="new-password" />
                          <button type="submit" className="btn-secondary btn-sm w-full">Restablecer</button>
                        </form>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card card-pad">
        <div className="flex items-start gap-3 text-sm text-slate-600">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" />
          <div>
            <p className="font-semibold text-navy-900">Permisos por rol</p>
            <p className="mt-1 text-xs leading-relaxed">
              <strong>Administrador:</strong> acceso completo, creación de préstamos,
              renovaciones, contabilidad, reportes y anulaciones.<br />
              <strong>Cobrador:</strong> solo sus clientes y préstamos asignados,
              registro de pagos, consulta de cuotas y recibos, y su propio historial.
              Los permisos se validan también en la base de datos con RLS.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
