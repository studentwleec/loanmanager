import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDaysISO, todayISO } from "@/lib/finance/dates";
import {
  ADMIN_ID,
  COLLECTOR_ID,
  asUser,
  createClient,
  createTestDb,
  num,
  q,
  q1,
  type TestDb,
} from "./harness";

let db: TestDb;
let clientId: string;
let loanId: string;
let installmentIds: string[];
let firstPaymentId: string;
let firstKey: string;

const FUTURE_DUE = addDaysISO(todayISO(), 7);

const rpcPayment = `select * from public.register_payment(
  $1::uuid, $2::numeric, $3::public.payment_method, $4::text, $5::text
)`;

beforeAll(async () => {
  db = await createTestDb();
  clientId = await createClient(db, {
    name: "María Pérez",
    phone: "809-555-2222",
    collectorId: COLLECTOR_ID,
  });

  await asUser(db, ADMIN_ID);
  const loan = await q1<{ id: string }>(
    db,
    `select * from public.create_loan(
      $1::uuid, $2::numeric, $3::date, $4::date, $5::numeric, $6::numeric,
      $7::smallint, $8::public.frequency, $9::uuid, $10::text
    )`,
    [clientId, 10000, "2026-01-05", "2026-01-12", 0.1, 0.3, 10, "weekly", COLLECTOR_ID, null],
  );
  loanId = loan.id;

  const installments = await q<{ id: string }>(
    db,
    "select id from public.installments where loan_id = $1 order by number",
    [loanId],
  );
  installmentIds = installments.map((row) => row.id);
});

afterAll(async () => {
  await db.close();
});

describe("pagos", () => {
  it("registra un pago parcial y reparte capital/ganancia", async () => {
    await asUser(db, COLLECTOR_ID);
    firstKey = `idem-${Date.now()}-a`;
    const payment = await q1<{
      id: string;
      payment_code: string;
      amount: string;
      principal_portion: string;
      profit_portion: string;
      balance_after: string;
    }>(db, rpcPayment, [installmentIds[0], 500, "cash", "Abono inicial", firstKey]);

    firstPaymentId = payment.id;
    expect(payment.payment_code).toMatch(/^REC-\d{4}-\d{6}$/);
    expect(num(payment.amount)).toBe(500);
    expect(num(payment.principal_portion)).toBe(384.62);
    expect(num(payment.profit_portion)).toBe(115.38);
    expect(num(payment.balance_after)).toBe(12500);

    const inst = await q1<{ paid_amount: string; status: string }>(
      db,
      "select paid_amount, status from public.installments where id = $1",
      [installmentIds[0]],
    );
    expect(num(inst.paid_amount)).toBe(500);
    expect(inst.status).toBe("partial");

    // El libro de caja solo es visible para administradores.
    await asUser(db, ADMIN_ID);
    const movement = await q1<{ type: string; direction: string; amount: string }>(
      db,
      "select type, direction, amount from public.cash_movements where reference_id = $1 and type = 'payment'",
      [payment.id],
    );
    expect(movement.type).toBe("payment");
    expect(movement.direction).toBe("in");
    expect(num(movement.amount)).toBe(500);
  });

  it("es idempotente: repetir la clave no duplica el pago", async () => {
    await asUser(db, COLLECTOR_ID);
    const again = await q1<{ id: string }>(db, rpcPayment, [
      installmentIds[0],
      500,
      "cash",
      "Reintento",
      firstKey,
    ]);
    expect(again.id).toBe(firstPaymentId);

    const count = await q1<{ count: string }>(
      db,
      "select count(*) from public.payments where loan_id = $1",
      [loanId],
    );
    expect(num(count.count)).toBe(1);

    const inst = await q1<{ paid_amount: string }>(
      db,
      "select paid_amount from public.installments where id = $1",
      [installmentIds[0]],
    );
    expect(num(inst.paid_amount)).toBe(500);
  });

  it("rechaza sobrepagos de la cuota y del préstamo", async () => {
    await asUser(db, COLLECTOR_ID);
    await expect(
      q(db, rpcPayment, [installmentIds[0], 900, "cash", null, `idem-over-${Date.now()}`]),
    ).rejects.toThrow(/balance de la cuota/i);

    await expect(
      q(db, rpcPayment, [installmentIds[0], 0, "cash", null, `idem-zero-${Date.now()}`]),
    ).rejects.toThrow(/mayor que cero/i);
  });

  it("completa una cuota con pago parcial acumulado", async () => {
    await asUser(db, COLLECTOR_ID);
    const payment = await q1<{ amount: string }>(db, rpcPayment, [
      installmentIds[0],
      800,
      "transfer",
      "Completa cuota 1",
      `idem-${Date.now()}-b`,
    ]);
    expect(num(payment.amount)).toBe(800);

    const inst = await q1<{ paid_amount: string; status: string }>(
      db,
      "select paid_amount, status from public.installments where id = $1",
      [installmentIds[0]],
    );
    expect(num(inst.paid_amount)).toBe(1300);
    expect(inst.status).toBe("paid");
  });

  it("liquida el préstamo y cuadra capital y ganancia al centavo", async () => {
    await asUser(db, COLLECTOR_ID);
    for (let index = 1; index < 10; index += 1) {
      await q(db, rpcPayment, [
        installmentIds[index],
        1300,
        index % 2 === 0 ? "cash" : "transfer",
        null,
        `idem-full-${index}-${Date.now()}`,
      ]);
    }

    const loan = await q1<{
      status: string;
      paid_at: string | null;
      paid_amount: string;
      principal_paid: string;
      profit_paid: string;
      balance: string;
    }>(db, "select * from public.v_loans where id = $1", [loanId]);

    expect(loan.status).toBe("paid");
    expect(loan.paid_at).not.toBeNull();
    expect(num(loan.paid_amount)).toBe(13000);
    expect(num(loan.principal_paid)).toBe(10000);
    expect(num(loan.profit_paid)).toBe(3000);
    expect(num(loan.balance)).toBe(0);

    await expect(
      q(db, rpcPayment, [installmentIds[9], 100, "cash", null, `idem-paid-${Date.now()}`]),
    ).rejects.toThrow(/no está activo/i);
  });

  it("no permite anular a un cobrador y exige motivo al administrador", async () => {
    await asUser(db, COLLECTOR_ID);
    await expect(
      q(db, `select * from public.void_payment($1::uuid, $2::text)`, [
        firstPaymentId,
        "Motivo válido",
      ]),
    ).rejects.toThrow(/administrador/i);

    await asUser(db, ADMIN_ID);
    await expect(
      q(db, `select * from public.void_payment($1::uuid, $2::text)`, [firstPaymentId, "abc"]),
    ).rejects.toThrow(/motivo/i);
  });

  it("anula un pago con reverso contable y auditoría", async () => {
    await asUser(db, ADMIN_ID);
    const voided = await q1<{ status: string; void_reason: string; voided_by: string }>(
      db,
      `select * from public.void_payment($1::uuid, $2::text)`,
      [firstPaymentId, "Error de captura del cobrador"],
    );
    expect(voided.status).toBe("voided");
    expect(voided.void_reason).toContain("Error de captura");
    expect(voided.voided_by).toBe(ADMIN_ID);

    const inst = await q1<{ paid_amount: string; status: string }>(
      db,
      "select paid_amount, status from public.installments where id = $1",
      [installmentIds[0]],
    );
    expect(num(inst.paid_amount)).toBe(800);
    expect(inst.status).toBe("partial");

    const loan = await q1<{ status: string; paid_at: string | null }>(
      db,
      "select status, paid_at from public.loans where id = $1",
      [loanId],
    );
    expect(loan.status).toBe("active");
    expect(loan.paid_at).toBeNull();

    const reversal = await q1<{ type: string; direction: string; amount: string }>(
      db,
      "select type, direction, amount from public.cash_movements where reference_id = $1 and type = 'payment_void'",
      [firstPaymentId],
    );
    expect(reversal.direction).toBe("out");
    expect(num(reversal.amount)).toBe(500);

    const audit = await q1<{ action: string }>(
      db,
      "select action from public.audit_logs where entity_id = $1 and action = 'payment.voided'",
      [firstPaymentId],
    );
    expect(audit.action).toBe("payment.voided");

    await expect(
      q(db, `select * from public.void_payment($1::uuid, $2::text)`, [
        firstPaymentId,
        "Segundo intento",
      ]),
    ).rejects.toThrow(/ya fue anulado/i);
  });

  it("el pago anulado ya no cuenta en los totales", async () => {
    const totals = await q1<{
      paid: string;
      principal: string;
      profit: string;
    }>(
      db,
      `select
        coalesce(sum(amount),0) as paid,
        coalesce(sum(principal_portion),0) as principal,
        coalesce(sum(profit_portion),0) as profit
       from public.payments where loan_id = $1 and status = 'active'`,
      [loanId],
    );
    expect(num(totals.paid)).toBe(12500);
    expect(num(totals.principal)).toBe(9615.38);
    expect(num(totals.profit)).toBe(2884.62);
  });
});

describe("renovaciones", () => {
  let renewalOldLoan: string;
  let renewalNewLoan: string;
  let renewalInstallments: string[];

  beforeAll(async () => {
    const client = await createClient(db, {
      name: "Juan Renovación",
      collectorId: COLLECTOR_ID,
    });
    await asUser(db, ADMIN_ID);
    const loan = await q1<{ id: string }>(
      db,
      `select * from public.create_loan(
        $1::uuid, $2::numeric, $3::date, $4::date, $5::numeric, $6::numeric,
        $7::smallint, $8::public.frequency, $9::uuid, $10::text
      )`,
      [client, 10000, "2026-01-05", "2026-01-12", 0.1, 0.3, 10, "weekly", COLLECTOR_ID, null],
    );
    renewalOldLoan = loan.id;
    const installments = await q<{ id: string }>(
      db,
      "select id from public.installments where loan_id = $1 order by number",
      [renewalOldLoan],
    );
    renewalInstallments = installments.map((row) => row.id);

    for (let index = 0; index < 8; index += 1) {
      await q(db, rpcPayment, [
        renewalInstallments[index],
        1300,
        "cash",
        null,
        `idem-renew-${index}-${Date.now()}`,
      ]);
    }
  });

  it("bloquea la renovación antes del mínimo o sin permisos", async () => {
    await asUser(db, COLLECTOR_ID);
    await expect(
      q(db, `select * from public.renew_loan($1::uuid, $2::numeric, $3::date, $4::text)`, [
        renewalOldLoan,
        10000,
        FUTURE_DUE,
        null,
      ]),
    ).rejects.toThrow(/administrador/i);

    await asUser(db, ADMIN_ID);
    const early = await createClient(db, { name: "Cliente Temprano" });
    const earlyLoan = await q1<{ id: string }>(
      db,
      `select * from public.create_loan(
        $1::uuid, $2::numeric, $3::date, $4::date, $5::numeric, $6::numeric,
        $7::smallint, $8::public.frequency, $9::uuid, $10::text
      )`,
      [early, 5000, "2026-01-05", "2026-01-12", 0.1, 0.3, 10, "weekly", null, null],
    );
    await expect(
      q(db, `select * from public.renew_loan($1::uuid, $2::numeric, $3::date, $4::text)`, [
        earlyLoan.id,
        5000,
        FUTURE_DUE,
        null,
      ]),
    ).rejects.toThrow(/al menos 8 cuotas/i);
  });

  it("rechaza capital insuficiente", async () => {
    await asUser(db, ADMIN_ID);
    await expect(
      q(db, `select * from public.renew_loan($1::uuid, $2::numeric, $3::date, $4::text)`, [
        renewalOldLoan,
        2600,
        FUTURE_DUE,
        null,
      ]),
    ).rejects.toThrow(/no cubre/i);
  });

  it("renueva, cancela contablemente el saldo anterior y crea el nuevo préstamo", async () => {
    await asUser(db, ADMIN_ID);
    const newLoan = await q1<{
      id: string;
      parent_loan_id: string;
      capital: string;
      contract_amount: string;
      profit_amount: string;
      total_debt: string;
      disbursed_amount: string;
      installments_count: number;
    }>(
      db,
      `select * from public.renew_loan($1::uuid, $2::numeric, $3::date, $4::text)`,
      [renewalOldLoan, 10000, FUTURE_DUE, "Renovación acordada"],
    );
    renewalNewLoan = newLoan.id;

    expect(newLoan.parent_loan_id).toBe(renewalOldLoan);
    expect(num(newLoan.capital)).toBe(10000);
    expect(num(newLoan.contract_amount)).toBe(1000);
    expect(num(newLoan.profit_amount)).toBe(3000);
    expect(num(newLoan.total_debt)).toBe(13000);
    expect(num(newLoan.disbursed_amount)).toBe(6400);
    expect(newLoan.installments_count).toBe(10);

    const oldLoan = await q1<{
      status: string;
      settled_balance: string;
      settled_at: string | null;
    }>(db, "select * from public.loans where id = $1", [renewalOldLoan]);
    expect(oldLoan.status).toBe("settled");
    expect(num(oldLoan.settled_balance)).toBe(2600);
    expect(oldLoan.settled_at).not.toBeNull();

    const settledInstallments = await q<{ status: string }>(
      db,
      "select status from public.installments where loan_id = $1 order by number",
      [renewalOldLoan],
    );
    expect(settledInstallments.filter((row) => row.status === "paid")).toHaveLength(8);
    expect(settledInstallments.filter((row) => row.status === "settled")).toHaveLength(2);

    const renewal = await q1<{
      previous_balance: string;
      new_total: string;
      new_disbursement: string;
    }>(db, "select * from public.renewals where original_loan_id = $1", [renewalOldLoan]);
    expect(num(renewal.previous_balance)).toBe(2600);
    expect(num(renewal.new_total)).toBe(13000);
    expect(num(renewal.new_disbursement)).toBe(6400);

    const settlement = await q1<{
      direction: string;
      amount: string;
      capital_portion: string;
      profit_portion: string;
    }>(
      db,
      "select direction, amount, capital_portion, profit_portion from public.cash_movements where type = 'renewal_settlement' and reference_id = $1",
      [renewalOldLoan],
    );
    expect(settlement.direction).toBe("none");
    expect(num(settlement.amount)).toBe(2600);
    expect(num(settlement.capital_portion)).toBe(2000);
    expect(num(settlement.profit_portion)).toBe(600);

    const disbursement = await q1<{ amount: string }>(
      db,
      "select amount from public.cash_movements where type = 'disbursement' and reference_id = $1",
      [renewalNewLoan],
    );
    expect(num(disbursement.amount)).toBe(6400);

    const newInstallments = await q<{ id: string }>(
      db,
      "select id from public.installments where loan_id = $1 order by number",
      [renewalNewLoan],
    );
    renewalInstallments = newInstallments.map((row) => row.id);
    expect(newInstallments).toHaveLength(10);
  });

  it("bloquea renovaciones duplicadas y anulaciones del préstamo renovado", async () => {
    await asUser(db, ADMIN_ID);
    await expect(
      q(db, `select * from public.renew_loan($1::uuid, $2::numeric, $3::date, $4::text)`, [
        renewalOldLoan,
        10000,
        FUTURE_DUE,
        null,
      ]),
    ).rejects.toThrow(/ya fue renovado/i);

    const payment = await q1<{ id: string }>(
      db,
      "select id from public.payments where loan_id = $1 and status = 'active' limit 1",
      [renewalOldLoan],
    );
    await expect(
      q(db, `select * from public.void_payment($1::uuid, $2::text)`, [
        payment.id,
        "Intento inválido",
      ]),
    ).rejects.toThrow(/renovado/i);
  });

  it("el cobrador ve el préstamo renovado y su historial", async () => {
    await asUser(db, COLLECTOR_ID);
    const loans = await q<{ status: string; parent_loan_id: string | null }>(
      db,
      "select status, parent_loan_id from public.loans where client_id in (select id from public.clients where full_name = 'Juan Renovación')",
    );
    expect(loans).toHaveLength(2);
    expect(loans.some((row) => row.status === "settled")).toBe(true);
    expect(loans.some((row) => row.status === "active")).toBe(true);
  });
});

describe("contabilidad y reportes", () => {
  it("registra gastos, ingresos y sus anulaciones en el libro de caja", async () => {
    await asUser(db, ADMIN_ID);
    const expense = await q1<{ id: string; amount: string }>(
      db,
      `select * from public.create_expense($1::date, $2::text, $3::text, $4::numeric, $5::public.payment_method)`,
      ["2026-02-01", "Operativos", "Combustible", 500, "cash"],
    );
    expect(num(expense.amount)).toBe(500);

    const out = await q1<{ direction: string; amount: string }>(
      db,
      "select direction, amount from public.cash_movements where reference_id = $1 and type = 'expense'",
      [expense.id],
    );
    expect(out.direction).toBe("out");
    expect(num(out.amount)).toBe(500);

    const voided = await q1<{ voided_at: string | null }>(
      db,
      `select * from public.void_expense($1::uuid, $2::text)`,
      [expense.id, "Gasto duplicado"],
    );
    expect(voided.voided_at).not.toBeNull();

    const reversal = await q1<{ direction: string; amount: string }>(
      db,
      "select direction, amount from public.cash_movements where reference_id = $1 and type = 'adjustment'",
      [expense.id],
    );
    expect(reversal.direction).toBe("in");

    await expect(
      q(db, `select * from public.void_expense($1::uuid, $2::text)`, [expense.id, "Otra vez"]),
    ).rejects.toThrow(/ya fue anulado/i);

    await q(
      db,
      `select public.register_income($1::date, $2::public.movement_type, $3::text, $4::numeric)`,
      ["2026-02-01", "capital_injection", "Aporte de capital inicial", 20000],
    );
    await q(
      db,
      `select public.register_income($1::date, $2::public.movement_type, $3::text, $4::numeric)`,
      ["2026-02-02", "other_income", "Comisión por servicio", 300],
    );
  });

  it("calcula el estado de resultados separando capital, contrato y ganancia", async () => {
    await asUser(db, ADMIN_ID);
    const pnl = await q1<Record<string, string>>(
      db,
      "select public.report_pnl($1::date, $2::date) as pnl",
      ["2020-01-01", "2035-12-31"],
    );
    const data = pnl.pnl as unknown as Record<string, number>;

    const expected = await q1<{
      contract: string;
      profit: string;
      capital: string;
      disbursements: string;
      expenses: string;
    }>(
      db,
      `select
        (select coalesce(sum(contract_portion),0) from public.cash_movements where type='contract_income') as contract,
        (select coalesce(sum(profit_portion) filter (where type in ('payment','renewal_settlement')),0)
           - coalesce(sum(profit_portion) filter (where type='payment_void'),0) from public.cash_movements) as profit,
        (select coalesce(sum(capital_portion) filter (where type in ('payment','renewal_settlement')),0)
           - coalesce(sum(capital_portion) filter (where type='payment_void'),0) from public.cash_movements) as capital,
        (select coalesce(sum(amount),0) from public.cash_movements where type='disbursement') as disbursements,
        (select coalesce(sum(amount),0) from public.expenses where voided_at is null) as expenses`,
    );

    expect(num(data.contract_income)).toBe(num(expected.contract));
    expect(num(data.profit_earned)).toBe(num(expected.profit));
    expect(num(data.capital_recovered)).toBe(num(expected.capital));
    expect(num(data.disbursements)).toBe(num(expected.disbursements));
    expect(num(data.expenses)).toBe(num(expected.expenses));
    expect(num(data.contract_income)).toBe(3500);
    expect(num(data.profit_earned)).toBe(5884.62);
    expect(num(data.capital_recovered)).toBe(19615.38);
    expect(num(data.expenses)).toBe(0);
  });

  it("agrupa pagos por día, semana y mes", async () => {
    await asUser(db, ADMIN_ID);
    const byDay = await q<{ period: string; total: string }>(
      db,
      "select * from public.report_payments($1::date, $2::date, 'day')",
      ["2020-01-01", "2035-12-31"],
    );
    expect(byDay.length).toBeGreaterThan(0);

    const byMonth = await q<{ period: string; total: string }>(
      db,
      "select * from public.report_payments($1::date, $2::date, 'month')",
      ["2020-01-01", "2035-12-31"],
    );
    expect(byMonth).toHaveLength(1);
    expect(num(byMonth[0].total)).toBe(22900);
  });

  it("calcula rendimiento de cobradores", async () => {
    await asUser(db, ADMIN_ID);
    const rows = await q<{
      collector_name: string;
      payments_count: string;
      collected: string;
      active_loans: string;
    }>(db, "select * from public.report_collectors($1::date, $2::date)", [
      "2020-01-01",
      "2035-12-31",
    ]);
    const collector = rows.find((row) => row.collector_name === "Cobrador Test");
    expect(collector).toBeDefined();
    expect(num(collector!.payments_count)).toBeGreaterThan(0);
    expect(num(collector!.collected)).toBeGreaterThan(0);
  });

  it("el dashboard devuelve métricas consistentes con el libro", async () => {
    await asUser(db, ADMIN_ID);
    const metrics = await q1<{ metrics: Record<string, number> }>(
      db,
      "select public.dashboard_metrics() as metrics",
    );
    const data = metrics.metrics;

    const ledger = await q1<{ balance: string }>(
      db,
      `select coalesce(sum(case direction when 'in' then amount when 'out' then -amount else 0 end),0) as balance
       from public.cash_movements`,
    );

    expect(num(data.cash_balance)).toBe(num(ledger.balance));
    expect(num(data.active_loans)).toBe(3);
    expect(num(data.pending_money)).toBe(20000);
    expect(num(data.renewals_available)).toBe(1);

    const series = await q(db, "select * from public.dashboard_series(8)");
    expect(series).toHaveLength(8);

    const days = await q(db, "select * from public.collections_by_day(7)");
    expect(days).toHaveLength(7);
  });
});

