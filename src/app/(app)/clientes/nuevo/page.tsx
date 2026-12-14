import type { Metadata } from "next";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { listActiveCollectors } from "@/lib/data/settings";
import { ClientForm } from "@/components/clients/client-form";
import { createClientAction } from "@/app/actions/clients";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NewClientPage({ searchParams }: PageProps<"/clientes/nuevo">) {
  await requireAdmin();
  const [collectors, params] = await Promise.all([listActiveCollectors(), searchParams]);
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Nuevo cliente"
        description="Registra los datos de contacto y asigna un cobrador si corresponde."
      />
      <Flash error={error} />
      <div className="card card-pad">
        <ClientForm
          action={createClientAction}
          collectors={collectors}
          submitLabel="Crear cliente"
          cancelHref="/clientes"
        />
      </div>
    </div>
  );
}
