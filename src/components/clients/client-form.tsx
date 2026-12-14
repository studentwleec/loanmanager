import Link from "next/link";

import type { CollectorOption } from "@/lib/data/settings";
import type { Client } from "@/lib/types";

export function ClientForm({
  action,
  collectors,
  client,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<void>;
  collectors: CollectorOption[];
  client?: Client;
  submitLabel: string;
  cancelHref: string;
}) {
  return (
    <form action={action} className="space-y-5">
      {client ? <input type="hidden" name="id" value={client.id} /> : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="full_name" className="label">
            Nombre completo <span className="text-red-500">*</span>
          </label>
          <input
            id="full_name"
            name="full_name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={client?.full_name ?? ""}
            className="field"
            placeholder="Ej. María Pérez"
            autoComplete="name"
          />
        </div>

        <div>
          <label htmlFor="phone" className="label">
            Teléfono <span className="text-red-500">*</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            minLength={7}
            maxLength={30}
            defaultValue={client?.phone ?? ""}
            className="field"
            placeholder="809-555-0100"
            autoComplete="tel"
          />
          <p className="hint">Se usa para contacto y WhatsApp.</p>
        </div>

        <div>
          <label htmlFor="collector_id" className="label">
            Cobrador asignado
          </label>
          <select
            id="collector_id"
            name="collector_id"
            defaultValue={client?.collector_id ?? ""}
            className="field"
          >
            <option value="">Sin cobrador asignado</option>
            {collectors.map((collector) => (
              <option key={collector.id} value={collector.id}>
                {collector.full_name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="address" className="label">
            Dirección
          </label>
          <input
            id="address"
            name="address"
            maxLength={250}
            defaultValue={client?.address ?? ""}
            className="field"
            placeholder="Calle, sector, ciudad"
            autoComplete="street-address"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="notes" className="label">
            Notas
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={1000}
            defaultValue={client?.notes ?? ""}
            className="field resize-y"
            placeholder="Referencias, observaciones, datos de contacto alternativos…"
          />
        </div>

        <div>
          <label htmlFor="status" className="label">
            Estado
          </label>
          <select
            id="status"
            name="status"
            defaultValue={client?.status ?? "active"}
            className="field"
          >
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
          </select>
          <p className="hint">Un cliente inactivo no puede recibir préstamos nuevos.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-5">
        <Link href={cancelHref} className="btn-secondary">
          Cancelar
        </Link>
        <button type="submit" className="btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
