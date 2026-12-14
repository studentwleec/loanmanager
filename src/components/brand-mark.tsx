import Link from "next/link";

import { cn } from "@/lib/utils";

export function BrandMark({
  size = "md",
  className,
  light = false,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
  light?: boolean;
}) {
  const box = size === "lg" ? "size-12 rounded-2xl" : size === "sm" ? "size-8 rounded-xl" : "size-10 rounded-xl";
  const icon = size === "lg" ? "size-6" : size === "sm" ? "size-4" : "size-5";
  const title = size === "lg" ? "text-lg" : size === "sm" ? "text-sm" : "text-base";

  return (
    <Link href="/dashboard" className={cn("group flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "grid shrink-0 place-items-center bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_10px_22px_-10px_rgba(37,89,235,0.8)]",
          box,
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={icon}
          aria-hidden="true"
        >
          <path d="M4 19V9" />
          <path d="M10 19V5" />
          <path d="M16 19v-7" />
          <path d="M22 19H2" />
          <path d="m16 7 5-4" />
          <path d="M16 3h5v5" />
        </svg>
      </span>
      <span className="leading-tight">
        <span
          className={cn(
            "block font-semibold tracking-tight",
            title,
            light ? "text-white" : "text-navy-900",
          )}
        >
          LoanManager
        </span>
        <span
          className={cn(
            "block text-[10px] font-semibold tracking-[0.22em] uppercase",
            light ? "text-brand-200" : "text-brand-600",
          )}
        >
          Pro
        </span>
      </span>
    </Link>
  );
}
