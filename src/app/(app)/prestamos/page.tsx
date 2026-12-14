import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Wallet } from "lucide-react";

import { LoanStatusBadge } from "@/components/ui/badges";
import { EmptyState, Flash, PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchForm } from "@/components/ui/search-form";
import { requireUser } from "@/lib/auth";
import { listLoans } from "@/lib/data/loans";
import { listActiveCollectors, getSettings } from "@/lib/data/settings";
import { money } from "@/lib/display";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Préstamos" };

export default async function LoansPage({ searchParams }: PageProps<"/prestamos">) {
  const [user, params, settings, collectors] = await Promise.all([
    requireUser(),
    searchParams,
    getSettings(),
    listActiveCollectors(),
  ]);

  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "active";
  const collector = typeof params.collector === "string" ? params.collector : "";
  const page = Number(params.page ?? "1") || 1;

  const result = await listLoans({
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
        title="Préstamos"
        description="Consulta el estado de cada préstamo, sus cuotas y balance pendiente."
        actions={
          isAdmin ? (
            <Link href="/prestamos/nuevo" className="btn-primary btn-sm">
              <Plus className="size-4" /> Nuevo préstamo
            </Link>
          ) : null
        }
      />

      <Flash message={message} error={error} />

      <div className="card">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
          <SearchForm
            action="/prestamos"
            placeholder="Buscar por préstamo, cliente o teléfono"
            defaultValue={q}
            extra={
              <>
                <select name="status" defaultValue={status} className="field w-auto py-2 text-xs">
                  <option value="all">Todos</option>
                  <option value="active">Activos</option>
                  <option value="paid">Pagados</option>
                  <option value="settled">Renovados</option>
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
            {result.total} préstamo{result.total === 1 ? "" : "s"}
          </p>
        </div>

        {result.rows.length === 0 ? (
          <EmptyState
            icon={<Wallet className="size-5" />}
            title="No se encontraron préstamos"
            description={
              q ? "Prueba con otra búsqueda." : "Crea el primer préstamo para comenzar."
            }
            action={
              isAdmin ? (
                <Link href="/prestamos/nuevo" className="btn-primary btn-sm">
                  <Plus className="size-4" /> Nuevo préstamo
                </Link>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Préstamo</th>
                  <th>Cliente</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Pagado</th>
                  <th className="text-right">Balance</th>
                  <th>Cuotas</th>
                  <th>Próximo pago</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((loan) => (
                  <tr key={loan.id}>
                    <td>
                      <Link href={`/prestamos/${loan.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:text-brand-800">
                        {loan.loan_number}
                      </Link>
                      <p className="text-[11px] text-slate-400">{formatDate(loan.start_date)}</p>
                    </td>
                    <td>
                      <Link href={`/clientes/${loan.client_id}`} className="font-medium text-navy-900 hover:text-brand-700">
                        {loan.client_name}
                      </Link>
                      <p className="text-[11px] text-slate-400">
                        {loan.collector_name ?? "Sin cobrador"}
                      </p>
                    </td>
                    <td className="money text-right">{money(loan.capital, settings)}</td>
                    <td className="money text-right">{money(loan.total_debt, settings)}</td>
                    <td className="money text-right text-emerald-700">{money(loan.paid_amount, settings)}</td>
                    <td className="money text-right">{money(loan.balance, settings)}</td>
                    <td className="whitespace-nowrap text-xs text-slate-600">
                      {loan.paid_installments}/{loan.installments_count}
                      {loan.overdue_installments > 0 ? (
                        <span className="ml-1 text-red-600">({loan.overdue_installments} atras.)</span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {loan.next_due_date ? formatDate(loan.next_due_date) : "—"}
                    </td>
                    <td><LoanStatusBadge status={loan.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={result.page}
          pageCount={result.pageCount}
          basePath="/prestamos"
          params={{ q, status: status === "all" ? undefined : status, collector }}
        />
      </div>
    </div>
  );
}
