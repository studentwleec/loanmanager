"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { logoutAction } from "@/app/actions/auth";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Panel general", icon: LayoutDashboard },
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/prestamos", label: "Préstamos", icon: Wallet },
  { href: "/pagos", label: "Pagos y cobros", icon: HandCoins },
  { href: "/renovaciones", label: "Renovaciones", icon: RefreshCw },
  { href: "/contabilidad", label: "Contabilidad", icon: BookOpen, adminOnly: true },
  { href: "/reportes", label: "Reportes", icon: BarChart3, adminOnly: true },
  { href: "/usuarios", label: "Usuarios", icon: ShieldCheck, adminOnly: true },
  { href: "/configuracion", label: "Configuración", icon: Settings, adminOnly: true },
];

export function Sidebar({
  user,
  businessName,
}: {
  user: { full_name: string; email: string; role: "admin" | "collector" };
  businessName: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const items = NAV.filter((item) => !item.adminOnly || user.role === "admin");

  const nav = (
    <nav className="flex flex-1 flex-col gap-1 px-3">
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn("nav-item", active && "nav-item-active")}
          >
            <Icon className="size-[18px] shrink-0" />
            <span className="flex-1">{item.label}</span>
            {active ? <ChevronRight className="size-3.5 opacity-60" /> : null}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-white/10 p-3">
      <Link
        href="/perfil"
        onClick={() => setOpen(false)}
        className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/8"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600/90 text-xs font-bold text-white ring-1 ring-white/20">
          {initials(user.full_name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-white">
            {user.full_name}
          </span>
          <span className="block truncate text-[11px] text-navy-300">
            {user.role === "admin" ? "Administrador" : "Cobrador"}
          </span>
        </span>
      </Link>
      <form action={logoutAction} className="mt-1">
        <button
          type="submit"
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-xs font-medium text-navy-300 transition-colors hover:bg-red-500/10 hover:text-red-300"
        >
          <LogOut className="size-4" />
          Cerrar sesión
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Barra móvil */}
      <div className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <BrandMark size="sm" />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-10 place-items-center rounded-xl border border-slate-200 text-navy-800"
          aria-label="Abrir menú"
        >
          <Menu className="size-5" />
        </button>
      </div>

      {/* Sidebar escritorio */}
      <aside className="no-print sticky top-0 hidden h-screen flex-col bg-navy-950 lg:flex">
        <div className="px-5 py-6">
          <BrandMark light />
          <p className="mt-2 truncate text-[11px] font-medium tracking-wide text-navy-400">
            {businessName}
          </p>
        </div>
        {nav}
        {footer}
      </aside>

      {/* Drawer móvil */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
          />
          <aside className="relative flex h-full w-[280px] flex-col bg-navy-950 shadow-pop">
            <div className="flex items-center justify-between px-5 py-5">
              <BrandMark light />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid size-9 place-items-center rounded-lg text-navy-300 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar menú"
              >
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      ) : null}
    </>
  );
}
