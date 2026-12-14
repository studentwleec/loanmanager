import "server-only";

import { PAGE_SIZE } from "@/lib/constants";
import type { AccountingData, PnlSummary } from "@/lib/data/accounting";
import type {
  ClientDetail,
  ClientListItem,
  ClientListResult,
} from "@/lib/data/clients";
import type { DashboardData } from "@/lib/data/dashboard";
import type {
  InstallmentOption,
  LoanDetail,
  LoanListResult,
  LoanOption,
  RenewalCandidate,
} from "@/lib/data/loans";
import type { PaymentListResult } from "@/lib/data/payments";
import type { RenewalEligibleLoan, RenewalListResult } from "@/lib/data/renewals";
import type { ExpenseReportRow, ReportsData } from "@/lib/data/reports";
import type { CollectorOption, UserWithRole } from "@/lib/data/settings";
import {
  addDaysISO,
  startOfMonthISO,
  startOfWeekISO,
  todayISO,
} from "@/lib/finance/dates";
import { fromCents } from "@/lib/finance/money";
import type {
  BusinessSettings,
  CashMovement,
  Client,
  CurrentUser,
  DashboardMetrics,
  InstallmentView,
  LoanStatus,
  LoanView,
  PaymentView,
  RenewalView,
  SeriesPoint,
  DailyCollection,
} from "@/lib/types";
import { devAll, devGet } from "./db";
import type {
  DevClientRow,
  DevExpenseRow,
  DevInstallmentRow,
  DevLoanRow,
  DevMovementRow,
  DevPaymentRow,
  DevRenewalRow,
  DevSettingsRow,
  DevUserRow,
} from "./rows";
import { getDevCurrentUser } from "./session";

const money = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? 0 : fromCents(Number(cents));

interface Snapshot {
  settings: DevSettingsRow;
  users: DevUserRow[];
  clients: DevClientRow[];
  loans: DevLoanRow[];
  installments: DevInstallmentRow[];
  payments: DevPaymentRow[];
  renewals: DevRenewalRow[];
  expenses: DevExpenseRow[];
  movements: DevMovementRow[];
}

function loadSettings(): DevSettingsRow {
  const row = devGet<DevSettingsRow>("select * from business_settings where id = 1");
  if (!row) throw new Error("La configuración local no está inicializada.");
  return row;
}

export function snapshot(): Snapshot {
  return {
    settings: loadSettings(),
    users: devAll<DevUserRow>("select * from users"),
    clients: devAll<DevClientRow>("select * from clients"),
    loans: devAll<DevLoanRow>("select * from loans"),
    installments: devAll<DevInstallmentRow>("select * from installments"),
    payments: devAll<DevPaymentRow>("select * from payments"),
    renewals: devAll<DevRenewalRow>("select * from renewals"),
    expenses: devAll<DevExpenseRow>("select * from expenses"),
    movements: devAll<DevMovementRow>("select * from cash_movements order by movement_date desc"),
  };
}

async function requireActor(): Promise<CurrentUser> {
  const actor = await getDevCurrentUser();
  if (!actor) throw new Error("No autenticado.");
  return actor;
}

function isAdmin(actor: CurrentUser) {
  return actor.role === "admin";
}

function dateInTimeZone(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const userById = (snap: Snapshot, id: string | null) =>
  id ? snap.users.find((user) => user.id === id) ?? null : null;

const clientById = (snap: Snapshot, id: string) =>
  snap.clients.find((client) => client.id === id) ?? null;

const loanById = (snap: Snapshot, id: string) =>
  snap.loans.find((loan) => loan.id === id) ?? null;

function activePaymentsFor(snap: Snapshot, loanId: string) {
  return snap.payments.filter(
    (payment) => payment.loan_id === loanId && payment.status === "active",
  );
}

function loanPaidCents(snap: Snapshot, loanId: string) {
  return activePaymentsFor(snap, loanId).reduce((sum, payment) => sum + payment.amount, 0);
}

function visibleLoans(snap: Snapshot, actor: CurrentUser) {
  return isAdmin(actor)
    ? snap.loans
    : snap.loans.filter((loan) => loan.collector_id === actor.id);
}

function visibleLoanIds(snap: Snapshot, actor: CurrentUser) {
  return new Set(visibleLoans(snap, actor).map((loan) => loan.id));
}

function visiblePayments(snap: Snapshot, actor: CurrentUser) {
  if (isAdmin(actor)) return snap.payments;
  const loanIds = visibleLoanIds(snap, actor);
  return snap.payments.filter(
    (payment) => payment.collector_id === actor.id || loanIds.has(payment.loan_id),
  );
}

function clientVisible(snap: Snapshot, actor: CurrentUser, client: DevClientRow) {
  if (isAdmin(actor)) return true;
  if (client.collector_id === actor.id) return true;
  return snap.loans.some(
    (loan) => loan.client_id === client.id && loan.collector_id === actor.id,
  );
}

function toClient(row: DevClientRow): Client {
  return {
    id: row.id,
    code: row.code,
    full_name: row.full_name,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    status: row.status,
    collector_id: row.collector_id,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function toSettings(row: DevSettingsRow): BusinessSettings {
  return {
    id: row.id,
    business_name: row.business_name,
    legal_name: row.legal_name,
    logo_url: row.logo_url,
    business_phone: row.business_phone,
    business_address: row.business_address,
    currency_code: row.currency_code,
    currency_symbol: row.currency_symbol,
    locale: row.locale,
    timezone: row.timezone,
    contract_rate: Number(row.contract_rate),
    profit_rate: Number(row.profit_rate),
    default_installments: Number(row.default_installments),
    default_frequency: row.default_frequency,
    renewal_min_paid_installments: Number(row.renewal_min_paid_installments),
    receipt_prefix: row.receipt_prefix,
    loan_prefix: row.loan_prefix,
    client_prefix: row.client_prefix,
    receipt_footer: row.receipt_footer,
    late_fee_enabled: Boolean(row.late_fee_enabled),
    updated_at: row.updated_at,
  };
}

export async function devGetSettings(): Promise<BusinessSettings> {
  return toSettings(loadSettings());
}

export async function devListActiveCollectors(): Promise<CollectorOption[]> {
  return devAll<DevUserRow>(
    "select * from users where status = 'active' order by full_name",
  ).map((user) => ({
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role_code,
    status: user.status,
  }));
}

export async function devListUsers(): Promise<UserWithRole[]> {
  return devAll<DevUserRow>("select * from users order by full_name").map((user) => ({
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    phone: user.phone,
    role_id: user.role_code === "admin" ? 1 : 2,
    status: user.status,
    created_at: user.created_at,
    updated_at: user.updated_at,
    role_code: user.role_code,
    role_name: user.role_code === "admin" ? "Administrador" : "Cobrador",
  }));
}

function effectiveInstallmentStatus(
  installment: DevInstallmentRow,
  loan: DevLoanRow,
  today: string,
): InstallmentView["effective_status"] {
  if (installment.status === "paid") return "paid";
  if (installment.status === "settled") return "settled";
  if (loan.status === "settled") return "settled";
  if (installment.due_date < today) return "late";
  if (installment.status === "partial") return "partial";
  return "pending";
}

function toInstallmentView(
  snap: Snapshot,
  installment: DevInstallmentRow,
  loan: DevLoanRow,
  today: string,
): InstallmentView {
  const client = clientById(snap, loan.client_id);
  const collector = userById(snap, loan.collector_id);
  return {
    id: installment.id,
    loan_id: installment.loan_id,
    number: installment.number,
    due_date: installment.due_date,
    amount: money(installment.amount),
    paid_amount: money(installment.paid_amount),
    status: installment.status,
    created_at: installment.created_at,
    effective_status: effectiveInstallmentStatus(installment, loan, today),
    balance: money(installment.amount - installment.paid_amount),
    loan_number: loan.loan_number,
    client_id: loan.client_id,
    client_name: client?.full_name ?? "",
    client_phone: client?.phone ?? "",
    collector_id: loan.collector_id,
    collector_name: collector?.full_name ?? null,
    loan_status: loan.status,
    total_debt: money(loan.total_debt),
  };
}

function toLoanView(snap: Snapshot, loan: DevLoanRow, today: string): LoanView {
  const client = clientById(snap, loan.client_id);
  const collector = userById(snap, loan.collector_id);
  const payments = activePaymentsFor(snap, loan.id);
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const principalPaid = payments.reduce((sum, payment) => sum + payment.principal_portion, 0);
  const profitPaid = payments.reduce((sum, payment) => sum + payment.profit_portion, 0);
  const installments = snap.installments.filter((item) => item.loan_id === loan.id);
  const open = installments.filter(
    (item) => item.status === "pending" || item.status === "partial",
  );
  const paidInstallments = installments.filter((item) => item.status === "paid").length;
  const overdue = open.filter((item) => item.due_date < today).length;
  const due = open.filter((item) => item.due_date === today).length;
  const nextDue = open
    .map((item) => item.due_date)
    .sort((a, b) => a.localeCompare(b))[0] ?? null;
  const isRenewed = snap.renewals.some((renewal) => renewal.original_loan_id === loan.id);
  const balanceCents = Math.max(loan.total_debt - paid, 0);
  const minPaid = Number(snap.settings.renewal_min_paid_installments);

  return {
    id: loan.id,
    loan_number: loan.loan_number,
    client_id: loan.client_id,
    collector_id: loan.collector_id,
    parent_loan_id: loan.parent_loan_id,
    capital: money(loan.capital),
    contract_rate: Number(loan.contract_rate),
    profit_rate: Number(loan.profit_rate),
    contract_amount: money(loan.contract_amount),
    profit_amount: money(loan.profit_amount),
    total_debt: money(loan.total_debt),
    disbursed_amount: money(loan.disbursed_amount),
    installment_amount: money(loan.installment_amount),
    installments_count: Number(loan.installments_count),
    frequency: loan.frequency,
    start_date: loan.start_date,
    first_due_date: loan.first_due_date,
    status: loan.status,
    notes: loan.notes,
    created_by: loan.created_by,
    created_at: loan.created_at,
    updated_at: loan.updated_at,
    paid_at: loan.paid_at,
    settled_at: loan.settled_at,
    settled_balance:
      loan.settled_balance === null ? null : money(loan.settled_balance),
    paid_amount: money(paid),
    balance: money(balanceCents),
    principal_paid: money(principalPaid),
    profit_paid: money(profitPaid),
    paid_installments: paidInstallments,
    pending_installments: open.length,
    overdue_installments: overdue,
    due_installments: due,
    next_due_date: nextDue,
    client_name: client?.full_name ?? "",
    client_phone: client?.phone ?? "",
    client_code: client?.code ?? "",
    collector_name: collector?.full_name ?? null,
    is_renewed: isRenewed,
    renewal_eligible:
      loan.status === "active" &&
      !isRenewed &&
      balanceCents > 0 &&
      paidInstallments >= minPaid,
  };
}

export async function devListClients(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  page?: number;
}): Promise<ClientListResult> {
  const actor = await requireActor();
  const snap = snapshot();
  const page = Math.max(1, params.page ?? 1);
  const search = (params.search ?? "").trim().toLowerCase();

  let rows = snap.clients.filter((client) => clientVisible(snap, actor, client));
  if (params.status === "active" || params.status === "inactive") {
    rows = rows.filter((client) => client.status === params.status);
  }
  if (params.collectorId) {
    rows = rows.filter((client) => client.collector_id === params.collectorId);
  }
  if (search) {
    rows = rows.filter(
      (client) =>
        client.full_name.toLowerCase().includes(search) ||
        client.phone.toLowerCase().includes(search) ||
        client.code.toLowerCase().includes(search),
    );
  }

  rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = rows.length;
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const mapped: ClientListItem[] = pageRows.map((client) => {
    const clientLoans = snap.loans.filter(
      (loan) => loan.client_id === client.id && loan.status === "active",
    );
    const totalDebt = clientLoans.reduce((sum, loan) => sum + loan.total_debt, 0);
    const paid = clientLoans.reduce((sum, loan) => sum + loanPaidCents(snap, loan.id), 0);
    const collector = userById(snap, client.collector_id);
    return {
      ...toClient(client),
      collector_name: collector?.full_name ?? null,
      active_loans: clientLoans.length,
      total_debt: money(totalDebt),
      balance: money(Math.max(totalDebt - paid, 0)),
    };
  });

  return {
    rows: mapped,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function devGetClientDetail(id: string): Promise<ClientDetail | null> {
  const actor = await requireActor();
  const snap = snapshot();
  const client = clientById(snap, id);
  if (!client || !clientVisible(snap, actor, client)) return null;

  const today = todayISO(snap.settings.timezone);
  const loans = visibleLoans(snap, actor).filter((loan) => loan.client_id === id);
  const loanIds = new Set(loans.map((loan) => loan.id));
  const loanViews = loans
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((loan) => toLoanView(snap, loan, today));
  const installments = snap.installments
    .filter((item) => loanIds.has(item.loan_id))
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
    .slice(0, 60)
    .map((item) => toInstallmentView(snap, item, loanById(snap, item.loan_id)!, today));
  const payments = snap.payments
    .filter((payment) => loanIds.has(payment.loan_id))
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
    .slice(0, 60)
    .map((payment) => toPaymentView(snap, payment));

  const relevant = loans.filter(
    (loan) => loan.status === "active" || loan.status === "paid",
  );
  const totalDebt = relevant.reduce((sum, loan) => sum + loan.total_debt, 0);
  const paid = relevant.reduce((sum, loan) => sum + loanPaidCents(snap, loan.id), 0);
  const balance = relevant.reduce(
    (sum, loan) => sum + Math.max(loan.total_debt - loanPaidCents(snap, loan.id), 0),
    0,
  );
  const collector = userById(snap, client.collector_id);

  return {
    client: { ...toClient(client), collector_name: collector?.full_name ?? null },
    loans: loanViews,
    installments,
    payments,
    totals: {
      totalDebt: money(totalDebt),
      paid: money(paid),
      balance: money(balance),
      activeLoans: loans.filter((loan) => loan.status === "active").length,
      completedLoans: loans.filter(
        (loan) => loan.status === "paid" || loan.status === "settled",
      ).length,
    },
  };
}

export async function devGetClientOptions() {
  const actor = await requireActor();
  const snap = snapshot();
  return snap.clients
    .filter((client) => client.status === "active" && clientVisible(snap, actor, client))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .slice(0, 500)
    .map((client) => ({
      id: client.id,
      code: client.code,
      full_name: client.full_name,
      phone: client.phone,
      collector_id: client.collector_id,
    }));
}

export async function devListLoans(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  clientId?: string;
  page?: number;
  pageSize?: number;
}): Promise<LoanListResult> {
  const actor = await requireActor();
  const snap = snapshot();
  const today = todayISO(snap.settings.timezone);
  const page = Math.max(1, params.page ?? 1);
  const pageSize = params.pageSize ?? PAGE_SIZE;
  const search = (params.search ?? "").trim().toLowerCase();

  let rows = visibleLoans(snap, actor);
  if (params.status && params.status !== "all") {
    rows = rows.filter((loan) => loan.status === params.status);
  }
  if (params.collectorId) {
    rows = rows.filter((loan) => loan.collector_id === params.collectorId);
  }
  if (params.clientId) {
    rows = rows.filter((loan) => loan.client_id === params.clientId);
  }
  if (search) {
    rows = rows.filter((loan) => {
      const client = clientById(snap, loan.client_id);
      return (
        loan.loan_number.toLowerCase().includes(search) ||
        (client?.full_name.toLowerCase().includes(search) ?? false) ||
        (client?.phone.toLowerCase().includes(search) ?? false) ||
        (client?.code.toLowerCase().includes(search) ?? false)
      );
    });
  }

  rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = rows.length;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  return {
    rows: pageRows.map((loan) => toLoanView(snap, loan, today)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function devGetLoanDetail(id: string): Promise<LoanDetail | null> {
  const actor = await requireActor();
  const snap = snapshot();
  const loan = loanById(snap, id);
  if (!loan) return null;
  if (!isAdmin(actor) && loan.collector_id !== actor.id) return null;

  const today = todayISO(snap.settings.timezone);
  const installments = snap.installments
    .filter((item) => item.loan_id === id)
    .sort((a, b) => a.number - b.number)
    .map((item) => toInstallmentView(snap, item, loan, today));
  const payments = snap.payments
    .filter((payment) => payment.loan_id === id)
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
    .map((payment) => toPaymentView(snap, payment));
  const renewal = snap.renewals.find((item) => item.original_loan_id === id) ?? null;
  const parent = loan.parent_loan_id ? loanById(snap, loan.parent_loan_id) : null;

  return {
    loan: toLoanView(snap, loan, today),
    installments,
    payments,
    renewal: renewal ? toRenewalView(snap, renewal) : null,
    parentLoanNumber: parent?.loan_number ?? null,
  };
}

export async function devListOpenLoanOptions(search?: string): Promise<LoanOption[]> {
  const actor = await requireActor();
  const snap = snapshot();
  const term = (search ?? "").trim().toLowerCase();
  return visibleLoans(snap, actor)
    .filter((loan) => loan.status === "active")
    .filter((loan) => {
      if (!term) return true;
      const client = clientById(snap, loan.client_id);
      return (
        loan.loan_number.toLowerCase().includes(term) ||
        (client?.full_name.toLowerCase().includes(term) ?? false) ||
        (client?.phone.toLowerCase().includes(term) ?? false)
      );
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 200)
    .map((loan) => {
      const client = clientById(snap, loan.client_id);
      return {
        id: loan.id,
        loan_number: loan.loan_number,
        client_name: client?.full_name ?? "",
        client_id: loan.client_id,
        balance: money(loan.total_debt - loanPaidCents(snap, loan.id)),
        installment_amount: money(loan.installment_amount),
      };
    });
}

export async function devListInstallmentOptions(loanId: string): Promise<InstallmentOption[]> {
  const actor = await requireActor();
  const snap = snapshot();
  const loan = loanById(snap, loanId);
  if (!loan) return [];
  if (!isAdmin(actor) && loan.collector_id !== actor.id) return [];
  const today = todayISO(snap.settings.timezone);
  return snap.installments
    .filter((item) => item.loan_id === loanId)
    .sort((a, b) => a.number - b.number)
    .map((item) => {
      const view = toInstallmentView(snap, item, loan, today);
      return {
        id: view.id,
        number: view.number,
        due_date: view.due_date,
        amount: view.amount,
        paid_amount: view.paid_amount,
        balance: view.balance,
        effective_status: view.effective_status,
      };
    });
}

export async function devGetRenewalCandidate(id: string): Promise<RenewalCandidate | null> {
  const actor = await requireActor();
  if (!isAdmin(actor)) return null;
  const snap = snapshot();
  const loan = loanById(snap, id);
  if (!loan) return null;
  const today = todayISO(snap.settings.timezone);
  return {
    loan: toLoanView(snap, loan, today),
    settings: {
      contract_rate: Number(snap.settings.contract_rate),
      profit_rate: Number(snap.settings.profit_rate),
      default_installments: Number(snap.settings.default_installments),
      renewal_min_paid_installments: Number(snap.settings.renewal_min_paid_installments),
    },
    alreadyRenewed: snap.renewals.some((renewal) => renewal.original_loan_id === id),
  };
}

function toPaymentView(snap: Snapshot, payment: DevPaymentRow): PaymentView {
  const loan = loanById(snap, payment.loan_id);
  const client = loan ? clientById(snap, loan.client_id) : null;
  const installment = snap.installments.find((item) => item.id === payment.installment_id);
  const collector = userById(snap, payment.collector_id);
  const paid = loan ? loanPaidCents(snap, loan.id) : 0;

  return {
    ...payment,
    amount: money(payment.amount),
    principal_portion: money(payment.principal_portion),
    profit_portion: money(payment.profit_portion),
    balance_after: money(payment.balance_after),
    client_id: loan?.client_id ?? "",
    client_name: client?.full_name ?? "",
    client_phone: client?.phone ?? "",
    client_code: client?.code ?? "",
    loan_number: loan?.loan_number ?? "",
    installment_number: installment?.number ?? 0,
    due_date: installment?.due_date ?? "",
    collector_name: collector?.full_name ?? null,
    loan_capital: money(loan?.capital ?? 0),
    loan_profit: money(loan?.profit_amount ?? 0),
    loan_total_debt: money(loan?.total_debt ?? 0),
    loan_status: (loan?.status ?? "active") as LoanStatus,
    loan_balance: money(Math.max((loan?.total_debt ?? 0) - paid, 0)),
  };
}

export async function devListPayments(params: {
  search?: string;
  status?: string;
  collectorId?: string;
  from?: string;
  to?: string;
  page?: number;
}): Promise<PaymentListResult> {
  const actor = await requireActor();
  const snap = snapshot();
  const page = Math.max(1, params.page ?? 1);
  const search = (params.search ?? "").trim().toLowerCase();

  let rows = visiblePayments(snap, actor);
  if (params.status === "active" || params.status === "voided") {
    rows = rows.filter((payment) => payment.status === params.status);
  }
  if (params.collectorId) {
    rows = rows.filter((payment) => payment.collector_id === params.collectorId);
  }
  if (params.from) rows = rows.filter((payment) => payment.paid_at.slice(0, 10) >= params.from!);
  if (params.to) rows = rows.filter((payment) => payment.paid_at.slice(0, 10) <= params.to!);

  if (search) {
    rows = rows.filter((payment) => {
      const loan = loanById(snap, payment.loan_id);
      const client = loan ? clientById(snap, loan.client_id) : null;
      return (
        payment.payment_code.toLowerCase().includes(search) ||
        (client?.full_name.toLowerCase().includes(search) ?? false) ||
        (loan?.loan_number.toLowerCase().includes(search) ?? false)
      );
    });
  }

  rows = rows.sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  const total = rows.length;
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const active = pageRows.filter((payment) => payment.status === "active");

  return {
    rows: pageRows.map((payment) => toPaymentView(snap, payment)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    totals: {
      amount: money(active.reduce((sum, payment) => sum + payment.amount, 0)),
      capital: money(active.reduce((sum, payment) => sum + payment.principal_portion, 0)),
      profit: money(active.reduce((sum, payment) => sum + payment.profit_portion, 0)),
    },
  };
}

export async function devGetPayment(id: string): Promise<PaymentView | null> {
  const actor = await requireActor();
  const snap = snapshot();
  const payment = snap.payments.find((item) => item.id === id);
  if (!payment) return null;
  if (!visiblePayments(snap, actor).some((item) => item.id === id)) return null;
  return toPaymentView(snap, payment);
}

export async function devListCollectorPayments(
  collectorId: string,
  limit = 30,
): Promise<PaymentView[]> {
  const actor = await requireActor();
  const snap = snapshot();
  if (!isAdmin(actor) && actor.id !== collectorId) return [];
  return snap.payments
    .filter((payment) => payment.collector_id === collectorId)
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
    .slice(0, limit)
    .map((payment) => toPaymentView(snap, payment));
}

export async function devListDueInstallments(
  today: string,
  limit = 15,
): Promise<InstallmentView[]> {
  const actor = await requireActor();
  const snap = snapshot();
  const loanIds = visibleLoanIds(snap, actor);
  return snap.installments
    .filter((item) => loanIds.has(item.loan_id))
    .map((item) => toInstallmentView(snap, item, loanById(snap, item.loan_id)!, today))
    .filter(
      (item) =>
        (item.effective_status === "pending" ||
          item.effective_status === "partial" ||
          item.effective_status === "late") &&
        item.due_date <= today,
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, limit);
}

function toRenewalView(snap: Snapshot, renewal: DevRenewalRow): RenewalView {
  const original = loanById(snap, renewal.original_loan_id);
  const next = loanById(snap, renewal.new_loan_id);
  const client = original ? clientById(snap, original.client_id) : null;
  const creator = userById(snap, renewal.created_by);
  return {
    id: renewal.id,
    original_loan_id: renewal.original_loan_id,
    new_loan_id: renewal.new_loan_id,
    previous_balance: money(renewal.previous_balance),
    new_capital: money(renewal.new_capital),
    new_contract: money(renewal.new_contract),
    new_profit: money(renewal.new_profit),
    new_total: money(renewal.new_total),
    new_disbursement: money(renewal.new_disbursement),
    notes: renewal.notes,
    created_by: renewal.created_by,
    created_at: renewal.created_at,
    original_loan_number: original?.loan_number ?? "",
    new_loan_number: next?.loan_number ?? "",
    client_id: original?.client_id ?? "",
    client_name: client?.full_name ?? "",
    client_code: client?.code ?? "",
    created_by_name: creator?.full_name ?? null,
  };
}

export async function devListRenewals(params: {
  search?: string;
  page?: number;
}): Promise<RenewalListResult> {
  const actor = await requireActor();
  const snap = snapshot();
  const page = Math.max(1, params.page ?? 1);
  const search = (params.search ?? "").trim().toLowerCase();
  const loanIds = visibleLoanIds(snap, actor);

  let rows = snap.renewals.filter((renewal) => loanIds.has(renewal.original_loan_id));
  if (search) {
    rows = rows.filter((renewal) => {
      const view = toRenewalView(snap, renewal);
      return (
        view.client_name.toLowerCase().includes(search) ||
        view.original_loan_number.toLowerCase().includes(search) ||
        view.new_loan_number.toLowerCase().includes(search)
      );
    });
  }
  rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = rows.length;
  return {
    rows: rows
      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      .map((renewal) => toRenewalView(snap, renewal)),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function devListRenewalEligibleLoans(): Promise<RenewalEligibleLoan[]> {
  const actor = await requireActor();
  const snap = snapshot();
  const today = todayISO(snap.settings.timezone);
  const minimum = Number(snap.settings.renewal_min_paid_installments);

  return visibleLoans(snap, actor)
    .filter((loan) => loan.status === "active")
    .map((loan) => toLoanView(snap, loan, today))
    .filter(
      (loan) =>
        !loan.is_renewed &&
        loan.balance > 0 &&
        loan.paid_installments >= minimum,
    )
    .sort((a, b) => b.paid_installments - a.paid_installments)
    .map((loan) => ({
      id: loan.id,
      loan_number: loan.loan_number,
      client_id: loan.client_id,
      client_name: loan.client_name,
      client_code: loan.client_code,
      capital: loan.capital,
      balance: loan.balance,
      paid_installments: loan.paid_installments,
      paid_amount: loan.paid_amount,
      total_debt: loan.total_debt,
      collector_name: loan.collector_name,
    }));
}

export async function devGetDashboardData(): Promise<DashboardData> {
  const actor = await requireActor();
  const snap = snapshot();
  const tz = snap.settings.timezone;
  const today = todayISO(tz);
  const monthStart = startOfMonthISO(today);
  const scoped = visibleLoans(snap, actor);
  const scopedIds = new Set(scoped.map((loan) => loan.id));
  const scopedPayments = snap.payments.filter(
    (payment) => payment.status === "active" && scopedIds.has(payment.loan_id),
  );
  const active = scoped.filter((loan) => loan.status === "active");
  const activeIds = new Set(active.map((loan) => loan.id));

  let capitalOutstanding = 0;
  let capitalDisbursed = 0;
  let pendingMoney = 0;
  let profitProjected = 0;
  for (const loan of active) {
    const payments = activePaymentsFor(snap, loan.id);
    const principalPaid = payments.reduce((sum, p) => sum + p.principal_portion, 0);
    const profitPaid = payments.reduce((sum, p) => sum + p.profit_portion, 0);
    capitalOutstanding += Math.max(loan.capital - principalPaid, 0);
    capitalDisbursed += loan.disbursed_amount;
    pendingMoney += Math.max(loan.total_debt - loanPaidCents(snap, loan.id), 0);
    profitProjected += Math.max(loan.profit_amount - profitPaid, 0);
  }

  let capitalRecovered = scopedPayments.reduce((sum, p) => sum + p.principal_portion, 0);
  let profitCollected = scopedPayments.reduce((sum, p) => sum + p.profit_portion, 0);
  for (const movement of snap.movements) {
    if (movement.type !== "renewal_settlement" || movement.reference_type !== "loan") continue;
    if (!movement.reference_id || !scopedIds.has(movement.reference_id)) continue;
    capitalRecovered += movement.capital_portion;
    profitCollected += movement.profit_portion;
  }

  const contractIncome = scoped
    .filter((loan) => loan.status !== "cancelled")
    .reduce((sum, loan) => sum + loan.contract_amount, 0);

  const clients = snap.clients.filter((client) => {
    if (client.status !== "active") return false;
    if (isAdmin(actor)) return true;
    return (
      client.collector_id === actor.id ||
      snap.loans.some(
        (loan) => loan.client_id === client.id && loan.collector_id === actor.id,
      )
    );
  });

  let pendingInstallments = 0;
  let overdueInstallments = 0;
  let overdueAmount = 0;
  let dueTodayCount = 0;
  let dueTodayAmount = 0;
  for (const installment of snap.installments) {
    if (!activeIds.has(installment.loan_id)) continue;
    if (installment.status !== "pending" && installment.status !== "partial") continue;
    pendingInstallments += 1;
    const balance = installment.amount - installment.paid_amount;
    if (installment.due_date < today) {
      overdueInstallments += 1;
      overdueAmount += balance;
    }
    if (installment.due_date === today) {
      dueTodayCount += 1;
      dueTodayAmount += balance;
    }
  }

  const collectedToday = scopedPayments
    .filter((p) => dateInTimeZone(p.paid_at, tz) === today)
    .reduce((sum, p) => sum + p.amount, 0);
  const collectedMonth = scopedPayments
    .filter((p) => {
      const date = dateInTimeZone(p.paid_at, tz);
      return date >= monthStart && date <= today;
    })
    .reduce((sum, p) => sum + p.amount, 0);

  const minPaid = Number(snap.settings.renewal_min_paid_installments);
  const renewalsAvailable = scoped.filter((loan) => {
    if (loan.status !== "active") return false;
    if (snap.renewals.some((renewal) => renewal.original_loan_id === loan.id)) return false;
    const paidInstallments = snap.installments.filter(
      (item) => item.loan_id === loan.id && item.status === "paid",
    ).length;
    return (
      paidInstallments >= minPaid && loan.total_debt > loanPaidCents(snap, loan.id)
    );
  }).length;

  let cashBalance = 0;
  let expensesMonth = 0;
  if (isAdmin(actor)) {
    cashBalance = snap.movements.reduce(
      (sum, m) => sum + (m.direction === "in" ? m.amount : m.direction === "out" ? -m.amount : 0),
      0,
    );
    expensesMonth = snap.expenses
      .filter(
        (expense) =>
          !expense.voided_at &&
          expense.expense_date >= monthStart &&
          expense.expense_date <= today,
      )
      .reduce((sum, expense) => sum + expense.amount, 0);
  }

  const metrics: DashboardMetrics = {
    cash_balance: money(cashBalance),
    capital_outstanding: money(capitalOutstanding),
    capital_disbursed: money(capitalDisbursed),
    capital_recovered: money(capitalRecovered),
    profit_projected: money(profitProjected),
    profit_collected: money(profitCollected),
    contract_income: money(contractIncome),
    pending_money: money(pendingMoney),
    active_loans: active.length,
    total_clients: clients.length,
    pending_installments: pendingInstallments,
    overdue_installments: overdueInstallments,
    overdue_amount: money(overdueAmount),
    due_today_amount: money(dueTodayAmount),
    due_today_count: dueTodayCount,
    collected_today: money(collectedToday),
    collected_month: money(collectedMonth),
    renewals_available: renewalsAvailable,
    expenses_month: money(expensesMonth),
  };

  const series: SeriesPoint[] = [];
  const currentWeek = startOfWeekISO(today);
  for (let index = 7; index >= 0; index -= 1) {
    const weekStart = addDaysISO(currentWeek, -7 * index);
    const weekEnd = addDaysISO(weekStart, 6);
    const payments = scopedPayments.filter((payment) => {
      const date = dateInTimeZone(payment.paid_at, tz);
      return date >= weekStart && date <= weekEnd;
    });
    series.push({
      week_start: weekStart,
      collected: money(payments.reduce((sum, p) => sum + p.amount, 0)),
      capital: money(payments.reduce((sum, p) => sum + p.principal_portion, 0)),
      profit: money(payments.reduce((sum, p) => sum + p.profit_portion, 0)),
    });
  }

  const daily: DailyCollection[] = [];
  for (let index = 6; index >= 0; index -= 1) {
    const day = addDaysISO(today, -index);
    const payments = scopedPayments.filter(
      (payment) => dateInTimeZone(payment.paid_at, tz) === day,
    );
    daily.push({
      day,
      amount: money(payments.reduce((sum, p) => sum + p.amount, 0)),
      count: payments.length,
    });
  }

  const recentPayments = scopedPayments
    .slice()
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
    .slice(0, 6)
    .map((payment) => toPaymentView(snap, payment));

  const installmentViews = snap.installments
    .filter((item) => activeIds.has(item.loan_id))
    .map((item) => toInstallmentView(snap, item, loanById(snap, item.loan_id)!, today));
  const upcoming = installmentViews
    .filter(
      (item) =>
        item.effective_status === "pending" ||
        item.effective_status === "partial" ||
        item.effective_status === "late",
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 7);
  const overdue = installmentViews
    .filter((item) => item.effective_status === "late")
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5);

  return { metrics, series, daily, recentPayments, upcoming, overdue };
}

function pnlFor(snap: Snapshot, from: string, to: string): PnlSummary {
  const tz = snap.settings.timezone;
  const inRange = snap.movements.filter((movement) => {
    const date = dateInTimeZone(movement.movement_date, tz);
    return date >= from && date <= to;
  });
  const total = (predicate: (movement: DevMovementRow) => boolean, field: keyof DevMovementRow) =>
    inRange
      .filter(predicate)
      .reduce((sum, movement) => sum + Number(movement[field] ?? 0), 0);

  const expenses = snap.expenses
    .filter(
      (expense) =>
        !expense.voided_at &&
        expense.expense_date >= from &&
        expense.expense_date <= to,
    )
    .reduce((sum, expense) => sum + expense.amount, 0);

  const paymentsCollected =
    total((m) => m.type === "payment", "amount") -
    total((m) => m.type === "payment_void", "amount");
  const capitalRecovered =
    total((m) => m.type === "payment" || m.type === "renewal_settlement", "capital_portion") -
    total((m) => m.type === "payment_void", "capital_portion");
  const profitEarned =
    total((m) => m.type === "payment" || m.type === "renewal_settlement", "profit_portion") -
    total((m) => m.type === "payment_void", "profit_portion");
  const contractIncome = total((m) => m.type === "contract_income", "contract_portion");
  const otherIncome = total((m) => m.type === "other_income", "amount");
  const capitalInjections = total((m) => m.type === "capital_injection", "amount");
  const cashIn = total((m) => m.direction === "in", "amount");
  const cashOut = total((m) => m.direction === "out", "amount");
  const netCash = cashIn - cashOut;
  const netIncome =
    contractIncome + profitEarned + otherIncome - expenses;

  const wrap = (value: number) => money(value);
  return {
    payments_collected: wrap(paymentsCollected),
    disbursements: wrap(total((m) => m.type === "disbursement", "amount")),
    capital_recovered: wrap(capitalRecovered),
    profit_earned: wrap(profitEarned),
    contract_income: wrap(contractIncome),
    expenses: wrap(expenses),
    other_income: wrap(otherIncome),
    capital_injections: wrap(capitalInjections),
    cash_in: wrap(cashIn),
    cash_out: wrap(cashOut),
    net_cash: wrap(netCash),
    net_income: wrap(netIncome),
  };
}

function toMovement(row: DevMovementRow): CashMovement {
  return {
    id: Number(row.id),
    movement_date: row.movement_date,
    type: row.type as CashMovement["type"],
    direction: row.direction,
    amount: money(row.amount),
    capital_portion: money(row.capital_portion),
    profit_portion: money(row.profit_portion),
    contract_portion: money(row.contract_portion),
    reference_type: row.reference_type,
    reference_id: row.reference_id,
    description: row.description,
    created_by: row.created_by,
    created_at: row.created_at,
  };
}

export async function devGetAccountingData(params: {
  from?: string;
  to?: string;
  type?: string;
  page?: number;
}): Promise<AccountingData> {
  const actor = await requireActor();
  if (!isAdmin(actor)) throw new Error("No autorizado.");
  const snap = snapshot();
  const today = todayISO(snap.settings.timezone);
  const from = params.from || startOfMonthISO(today);
  const to = params.to || today;
  const page = Math.max(1, params.page ?? 1);
  const pageSize = 20;
  const tz = snap.settings.timezone;

  let movements = snap.movements.filter((movement) => {
    const date = dateInTimeZone(movement.movement_date, tz);
    return date >= from && date <= to;
  });
  if (params.type && params.type !== "all") {
    movements = movements.filter((movement) => movement.type === params.type);
  }
  const movementTotal = movements.length;
  const pageMovements = movements
    .slice()
    .sort((a, b) => b.movement_date.localeCompare(a.movement_date))
    .slice((page - 1) * pageSize, page * pageSize)
    .map(toMovement);

  const expenses: ExpenseReportRow[] = snap.expenses
    .filter((expense) => expense.expense_date >= from && expense.expense_date <= to)
    .sort((a, b) => `${b.expense_date}${b.created_at}`.localeCompare(`${a.expense_date}${a.created_at}`))
    .map((expense) => ({
      id: expense.id,
      expense_date: expense.expense_date,
      category: expense.category,
      description: expense.description,
      amount: money(expense.amount),
      method: expense.method,
      created_by_name: userById(snap, expense.created_by)?.full_name ?? null,
      is_voided: Boolean(expense.voided_at),
      void_reason: expense.void_reason,
    }));

  return {
    from,
    to,
    pnl: pnlFor(snap, from, to),
    movements: pageMovements,
    expenses,
    movementTotal,
  };
}

export async function devGetReportsData(params: {
  from?: string;
  to?: string;
  group?: string;
}): Promise<ReportsData> {
  const actor = await requireActor();
  if (!isAdmin(actor)) throw new Error("No autorizado.");
  const snap = snapshot();
  const tz = snap.settings.timezone;
  const today = todayISO(tz);
  const from = params.from || startOfMonthISO(today);
  const to = params.to || today;
  const group: "day" | "week" | "month" =
    params.group === "week" || params.group === "month" ? params.group : "day";

  const activePayments = snap.payments.filter(
    (payment) =>
      payment.status === "active" &&
      dateInTimeZone(payment.paid_at, tz) >= from &&
      dateInTimeZone(payment.paid_at, tz) <= to,
  );

  const groups = new Map<
    string,
    { payments_count: number; total: number; capital: number; profit: number }
  >();
  for (const payment of activePayments) {
    const date = dateInTimeZone(payment.paid_at, tz);
    const period =
      group === "month"
        ? date.slice(0, 7)
        : group === "week"
          ? startOfWeekISO(date)
          : date;
    const current = groups.get(period) ?? {
      payments_count: 0,
      total: 0,
      capital: 0,
      profit: 0,
    };
    current.payments_count += 1;
    current.total += payment.amount;
    current.capital += payment.principal_portion;
    current.profit += payment.profit_portion;
    groups.set(period, current);
  }
  const payments = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, values]) => ({
      period,
      payments_count: values.payments_count,
      total: money(values.total),
      capital: money(values.capital),
      profit: money(values.profit),
    }));

  const expenses: ExpenseReportRow[] = snap.expenses
    .filter((expense) => expense.expense_date >= from && expense.expense_date <= to)
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
    .map((expense) => ({
      id: expense.id,
      expense_date: expense.expense_date,
      category: expense.category,
      description: expense.description,
      amount: money(expense.amount),
      method: expense.method,
      created_by_name: userById(snap, expense.created_by)?.full_name ?? null,
      is_voided: Boolean(expense.voided_at),
      void_reason: expense.void_reason,
    }));

  const collectors = snap.users
    .filter((user) => user.status === "active")
    .map((user) => {
      const userPayments = activePayments.filter(
        (payment) => payment.collector_id === user.id,
      );
      const userLoans = snap.loans.filter(
        (loan) => loan.collector_id === user.id && loan.status === "active",
      );
      return {
        collector_id: user.id,
        collector_name: user.full_name,
        payments_count: userPayments.length,
        collected: money(userPayments.reduce((sum, p) => sum + p.amount, 0)),
        profit: money(userPayments.reduce((sum, p) => sum + p.profit_portion, 0)),
        active_loans: userLoans.length,
        pending_balance: money(
          userLoans.reduce(
            (sum, loan) => sum + Math.max(loan.total_debt - loanPaidCents(snap, loan.id), 0),
            0,
          ),
        ),
      };
    })
    .sort((a, b) => b.collected - a.collected || a.collector_name.localeCompare(b.collector_name));

  const considered = snap.loans.filter((loan) => loan.status !== "cancelled");
  const activeLoans = considered.filter((loan) => loan.status === "active");

  const totalExpenses = expenses
    .filter((expense) => !expense.is_voided)
    .reduce((sum, expense) => sum + expense.amount, 0);

  return {
    from,
    to,
    group,
    payments,
    pnl: pnlFor(snap, from, to),
    collectors,
    expenses,
    loans: {
      active: activeLoans.length,
      paid: considered.filter((loan) => loan.status === "paid").length,
      settled: considered.filter((loan) => loan.status === "settled").length,
      total: considered.length,
      pendingBalance: money(
        activeLoans.reduce(
          (sum, loan) => sum + Math.max(loan.total_debt - loanPaidCents(snap, loan.id), 0),
          0,
        ),
      ),
      capitalActive: money(activeLoans.reduce((sum, loan) => sum + loan.capital, 0)),
    },
    renewalsCount: snap.renewals.filter((renewal) => {
      const date = dateInTimeZone(renewal.created_at, tz);
      return date >= from && date <= to;
    }).length,
    totals: {
      payments: payments.reduce((sum, row) => sum + row.payments_count, 0),
      capital: money(activePayments.reduce((sum, p) => sum + p.principal_portion, 0)),
      profit: money(activePayments.reduce((sum, p) => sum + p.profit_portion, 0)),
      expenses: money(totalExpenses),
      collected: money(activePayments.reduce((sum, p) => sum + p.amount, 0)),
    },
  };
}

/** Utilidad usada por exportaciones locales para el nombre del período. */
export function reportPeriodLabel(period: string, group: string) {
  if (group === "month" && /^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("es-DO", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return period;
}

// Evita que TypeScript elimine importaciones usadas solo en tipos.
export type { DevClientRow, DevLoanRow, DevPaymentRow };
