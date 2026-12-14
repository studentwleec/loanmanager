import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const TONES = {
  brand: "bg-brand-50 text-brand-700 ring-brand-200/70",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  amber: "bg-amber-50 text-amber-700 ring-amber-200/70",
  red: "bg-red-50 text-red-700 ring-red-200/70",
  navy: "bg-navy-50 text-navy-700 ring-navy-200/70",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
} as const;

export type KpiTone = keyof typeof TONES;

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
  href,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: KpiTone;
  href?: string;
  className?: string;
}) {
  const body = (
    <div className={cn("card card-pad h-full transition-shadow hover:shadow-lg", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="kpi-label">{label}</p>
        <span className={cn("grid size-9 place-items-center rounded-xl ring-1 ring-inset", TONES[tone])}>
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p className="mt-3 font-mono text-[22px] font-semibold tracking-tight text-navy-900 tabular-nums">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );

  return href ? <Link href={href}>{body}</Link> : body;
}
