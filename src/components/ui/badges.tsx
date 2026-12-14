import {
  INSTALLMENT_STATUS_LABEL,
  LOAN_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const LOAN_CLASS: Record<string, string> = {
  active: "badge-info",
  paid: "badge-success",
  settled: "badge-navy",
  cancelled: "badge-neutral",
};

const INSTALLMENT_CLASS: Record<string, string> = {
  pending: "badge-neutral",
  partial: "badge-warning",
  paid: "badge-success",
  late: "badge-danger",
  settled: "badge-navy",
};

const PAYMENT_CLASS: Record<string, string> = {
  active: "badge-success",
  voided: "badge-danger",
};

export function LoanStatusBadge({ status }: { status: string }) {
  return (
    <span className={cn(LOAN_CLASS[status] ?? "badge-neutral")}>
      {LOAN_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function InstallmentStatusBadge({ status }: { status: string }) {
  return (
    <span className={cn(INSTALLMENT_CLASS[status] ?? "badge-neutral")}>
      {INSTALLMENT_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return (
    <span className={cn(PAYMENT_CLASS[status] ?? "badge-neutral")}>
      {PAYMENT_STATUS_LABEL[status] ?? status}
    </span>
  );
}
