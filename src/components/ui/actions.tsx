"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function ConfirmButton({
  message,
  children,
  className,
  variant = "danger",
}: {
  message: string;
  children: ReactNode;
  className?: string;
  variant?: "danger" | "primary" | "secondary";
}) {
  const [armed, setArmed] = useState(false);

  return (
    <button
      type="submit"
      className={cn(
        variant === "danger" ? "btn-danger btn-sm" : variant === "primary" ? "btn-primary btn-sm" : "btn-secondary btn-sm",
        className,
      )}
      onClick={(event) => {
        if (!armed) {
          event.preventDefault();
          if (window.confirm(message)) {
            setArmed(true);
            // Reintenta el envío en el siguiente tick con el formulario real.
            const form = event.currentTarget.form;
            form?.requestSubmit();
          }
        }
      }}
    >
      {children}
    </button>
  );
}

export function PrintButton({ label = "Imprimir" }: { label?: string }) {
  return (
    <button type="button" className="btn-secondary btn-sm" onClick={() => window.print()}>
      {label}
    </button>
  );
}

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        } catch {
          window.prompt("Copia el texto:", text);
        }
      }}
    >
      {copied ? "Copiado" : label}
    </button>
  );
}

export function WhatsAppShare({
  phone,
  text,
  label = "Enviar por WhatsApp",
}: {
  phone?: string | null;
  text: string;
  label?: string;
}) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const normalized = digits.length === 10 ? `1${digits}` : digits;
  const href = normalized
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <a href={href} target="_blank" rel="noreferrer" className="btn-success btn-sm">
      {label}
    </a>
  );
}
