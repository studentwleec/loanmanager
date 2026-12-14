import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export function Pagination({
  page,
  pageCount,
  basePath,
  params,
}: {
  page: number;
  pageCount: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return null;

  function href(target: number) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <p className="text-xs text-slate-500">
        Página <span className="font-semibold text-navy-800">{page}</span> de {pageCount}
      </p>
      <div className="flex items-center gap-1">
        <Link
          href={href(Math.max(1, page - 1))}
          aria-disabled={page <= 1}
          className={cn("btn-secondary btn-sm", page <= 1 && "pointer-events-none opacity-50")}
        >
          <ChevronLeft className="size-3.5" /> Anterior
        </Link>
        <Link
          href={href(Math.min(pageCount, page + 1))}
          aria-disabled={page >= pageCount}
          className={cn(
            "btn-secondary btn-sm",
            page >= pageCount && "pointer-events-none opacity-50",
          )}
        >
          Siguiente <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
