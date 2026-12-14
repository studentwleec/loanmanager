import type { Metadata } from "next";
import Link from "next/link";

import { LoanForm } from "./loan-form";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { getClientOptions } from "@/lib/data/clients";
import { listActiveCollectors, getSettings } from "@/lib/data/settings";
import { addDaysISO, todayISO } from "@/lib/finance/dates";

export const metadata: Metadata = { title: "Nuevo préstamo" };

export default async function NewLoanPage({ searchParams }: PageProps<"/prestamos/nuevo">) {
  await requireAdmin();
  const [clients, collectors, settings, params] = await Promise.all([
    getClientOptions(),
    listActiveCollectors(),
    getSettings(),
    searchParams,
  ]);

  const today = todayISO(settings.timezone);
  const error = typeof params.error === "string" ? params.error : null;
  const initialClientId =
    typeof params.client === "string" ? params.client : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nuevo préstamo"
        description="Calcula el contrato, la ganancia, la deuda total y el plan de cuotas antes de confirmar."
        actions={
          <Link href="/prestamos" className="btn-secondary btn-sm">
            Volver a préstamos
          </Link>
        }
      />
      <Flash error={error} />
      <LoanForm
        clients={clients}
        collectors={collectors}
        defaults={{
          contractRate: settings.contract_rate,
          profitRate: settings.profit_rate,
          installments: settings.default_installments,
          frequency: settings.default_frequency,
        }}
        today={today}
        defaultFirstDue={addDaysISO(today, 7)}
        initialClientId={initialClientId}
        currencySymbol={settings.currency_symbol}
      />
    </div>
  );
}
