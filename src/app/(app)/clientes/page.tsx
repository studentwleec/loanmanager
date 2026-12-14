import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";

import { Flash, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchForm } from "@/components/ui/search-form";
import { requireUser } from "@/lib/auth";
import { listClients } from "@/lib/data/clients";
import { listActiveCollectors, getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientsPage({ searchParams }: PageProps<"/clientes">) {
  const [user, params, settings, collectors] = await Promise.all([
    requireUser(),
    searchParams,
    getSettings(),
    listActiveCollectors(),
  ]);

  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "all";
  const collector = typeof params.collector === "string" ? params.collector : "";
  const page = Number(params.page ?? "1") || 1;

  const result = await listClients({
    search: q,
    status,
    collectorId: collector || undefined,
    page,
  });

  const message = typeof params.message === "string" ? params.message : null;
  const error = typeof params.error === "string" ? params.error : null;
  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clientes"
        description="Gestiona la información de tus clientes, su historial y cobrador asignado."
        actions={
          isAdmin ? (
            <Link href="/clientes/nuevo" className="btn-primary btn-sm">
              <Plus className="size-4" /> Nuevo cliente
            </Link>
          ) : null
        }
      />

      <Flash message={message} error={error} />

      <div className="card">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
          <SearchForm
            action="/clientes"
            placeholder="Buscar por nombre, teléfono o código"
            defaultValue={q}
            extra={
              <>
                <select name="status" defaultValue={status} className="field w-auto py-2 text-xs">
                  <option value="all">Todos los estados</option>
                  <option value="active">Activos</option>
                  <option value="inactive">Inactivos</option>
                </select>
                {isAdmin ? (
                  <select name="collector" defaultValue={collector} className="field w-auto py-2 text-xs">
                    <option value="">Todos los cobradores</option>
                    {collectors.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.full_name}
                      </option>
                    ))}
                  </select>
                ) : null}
              </>
            }
          />
          <p className="text-xs text-slate-500">
            {result.total} cliente{result.total === 1 ? "" : "s"}
          </p>
        </div>

        {result.rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title="No se encontraron clientes"
            description={
              q || status !== "all"
                ? "Prueba con otros filtros de búsqueda."
                : "Crea tu primer cliente para comenzar a registrar préstamos."
            }
            action={
              isAdmin ? (
                <Link href="/clientes/nuevo" className="btn-primary btn-sm">
                  <Plus className="size-4" /> Nuevo cliente
                </Link>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Cliente</th>
                  <th>Teléfono</th>
                  <th>Cobrador</th>
                  <th className="text-right">Préstamos</th>
                  <th className="text-right">Balance</th>
                  <th>Estado</th>
                  <th>Creado</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((client) => (
                  <tr key={client.id}>
                    <td className="font-mono text-xs text-slate-500">{client.code}</td>
                    <td>
                      <Link
                        href={`/clientes/${client.id}`}
                        className="font-medium text-navy-900 hover:text-brand-700"
                      >
                        {client.full_name}
                      </Link>
                      {client.address ? (
                        <p className="max-w-[220px] truncate text-xs text-slate-400">
                          {client.address}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap">{client.phone}</td>
                    <td className="text-slate-600">{client.collector_name ?? "—"}</td>
                    <td className="text-right">{client.active_loans}</td>
                    <td className="money text-right">{money(client.balance, settings)}</td>
                    <td>
                      <span className={client.status === "active" ? "badge-success" : "badge-neutral"}>
                        {client.status === "active" ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-500">
                      {formatDate(client.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          basePath="/clientes"
          params={{ q, status: status === "all" ? undefined : status, collector }}
        />
      </div>
    </div>
  );
}
