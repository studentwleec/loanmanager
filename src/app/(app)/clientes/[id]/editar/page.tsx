import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClientForm } from "@/components/clients/client-form";
import { updateClientAction } from "@/app/actions/clients";
import { Flash, PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { getClientDetail } from "@/lib/data/clients";
import { listActiveCollectors } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditClientPage({ params, searchParams }: PageProps<"/clientes/[id]/editar">) {
  await requireAdmin();
  const { id } = await params;
  const [detail, collectors, search] = await Promise.all([
    getClientDetail(id),
    listActiveCollectors(),
    searchParams,
  ]);

  if (!detail) notFound();
  const error = typeof search.error === "string" ? search.error : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Editar cliente"
        description={`${detail.client.full_name} · ${detail.client.code}`}
      />
      <Flash error={error} />
      <div className="card card-pad">
        <ClientForm
          action={updateClientAction}
          collectors={collectors}
          client={detail.client}
          submitLabel="Guardar cambios"
          cancelHref={`/clientes/${id}`}
        />
      </div>
    </div>
  );
}
