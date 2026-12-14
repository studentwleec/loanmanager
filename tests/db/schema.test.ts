import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ADMIN_ID,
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

beforeAll(async () => {
  db = await createTestDb();
  clientId = await createClient(db, {
    name: "Cliente Inicial",
    collectorId: "22222222-2222-4222-8222-222222222222",
  });
});

afterAll(async () => {
  await db.close();
});

describe("esquema y configuración inicial", () => {
  it("crea roles y configuración por defecto", async () => {
    const roles = await q<{ code: string }>(db, "select code from public.roles order by id");
    expect(roles.map((role) => role.code)).toEqual(["admin", "collector"]);

    const settings = await q1<{
      contract_rate: string;
      profit_rate: string;
      default_installments: number;
      default_frequency: string;
    }>(db, "select * from public.business_settings where id = 1");

    expect(num(settings.contract_rate)).toBe(0.1);
    expect(num(settings.profit_rate)).toBe(0.3);
    expect(settings.default_installments).toBe(10);
    expect(settings.default_frequency).toBe("weekly");
  });
});

describe("creación de préstamos", () => {
  it("genera cuotas, movimientos y auditoría en una transacción", async () => {
    await asUser(db, ADMIN_ID);

    const loan = await q1<{
      id: string;
      loan_number: string;
      contract_amount: string;
      profit_amount: string;
      total_debt: string;
      disbursed_amount: string;
      installment_amount: string;
      installments_count: number;
    }>(
      db,
      `select * from public.create_loan(
        $1::uuid, $2::numeric, $3::date, $4::date, $5::numeric, $6::numeric,
        $7::smallint, $8::public.frequency, $9::uuid, $10::text
      )`,
      [
        clientId,
        10000,
        "2026-01-05",
        "2026-01-12",
        0.1,
        0.3,
        10,
        "weekly",
        "22222222-2222-4222-8222-222222222222",
        "Préstamo de prueba",
      ],
    );

    expect(loan.loan_number).toMatch(/^P-\d{4}-\d{5}$/);
    expect(num(loan.contract_amount)).toBe(1000);
    expect(num(loan.profit_amount)).toBe(3000);
    expect(num(loan.total_debt)).toBe(13000);
    expect(num(loan.disbursed_amount)).toBe(9000);
    expect(num(loan.installment_amount)).toBe(1300);
    expect(loan.installments_count).toBe(10);

    const installments = await q<{ number: number; due_date: string; amount: string }>(
      db,
      "select number, due_date, amount from public.installments where loan_id = $1 order by number",
      [loan.id],
    );
    expect(installments).toHaveLength(10);
    expect(new Date(installments[0].due_date).toISOString().slice(0, 10)).toBe("2026-01-12");
    expect(new Date(installments[9].due_date).toISOString().slice(0, 10)).toBe("2026-03-16");
    const sum = installments.reduce((acc, item) => acc + num(item.amount), 0);
    expect(sum).toBe(13000);

    const movements = await q<{ type: string; direction: string; amount: string }>(
      db,
      "select type, direction, amount from public.cash_movements where reference_id = $1 order by id",
      [loan.id],
    );
    expect(movements).toEqual([
      { type: "disbursement", direction: "out", amount: "9000.00" },
      { type: "contract_income", direction: "none", amount: "1000.00" },
    ]);

    const audit = await q<{ action: string }>(
      db,
      "select action from public.audit_logs where entity_id = $1",
      [loan.id],
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].action).toBe("loan.created");
  });

  it("rechaza capital inválido y clientes inactivos", async () => {
    await asUser(db, ADMIN_ID);
    await expect(
      q(db, `select * from public.create_loan($1::uuid, 0::numeric, current_date, current_date, 0.1::numeric, 0.3::numeric, 10::smallint, 'weekly'::public.frequency)`, [
        clientId,
      ]),
    ).rejects.toThrow(/capital/i);

    const inactive = await createClient(db, { name: "Inactivo", status: "inactive" });
    await expect(
      q(db, `select * from public.create_loan($1::uuid, 1000::numeric, current_date, current_date, 0.1::numeric, 0.3::numeric, 10::smallint, 'weekly'::public.frequency)`, [
        inactive,
      ]),
    ).rejects.toThrow(/inactivo/i);
  });
});

describe("permisos y RLS", () => {
  it("un cobrador solo ve sus préstamos y clientes", async () => {
    await asUser(db, ADMIN_ID);
    const otherClient = await createClient(db, { name: "Cliente Ajeno" });
    await q(
      db,
      `select * from public.create_loan($1::uuid, 5000::numeric, current_date, current_date, 0.1::numeric, 0.3::numeric, 10::smallint, 'weekly'::public.frequency)`,
      [otherClient],
    );

    await asUser(db, "22222222-2222-4222-8222-222222222222");
    const loans = await q<{ client_name: string }>(db, "select client_name from public.v_loans");
    expect(loans).toHaveLength(1);
    expect(loans[0].client_name).toBe("Cliente Inicial");

    const clients = await q<{ full_name: string }>(db, "select full_name from public.clients");
    expect(clients.map((row) => row.full_name)).not.toContain("Cliente Ajeno");

    await expect(
      q(db, `select * from public.create_loan($1::uuid, 1000::numeric, current_date, current_date, 0.1::numeric, 0.3::numeric, 10::smallint, 'weekly'::public.frequency)`, [
        otherClient,
      ]),
    ).rejects.toThrow(/administrador/i);
  });

  it("no permite escrituras directas en tablas financieras", async () => {
    await asUser(db, ADMIN_ID);
    await expect(
      q(db, `update public.loans set capital = 1`),
    ).rejects.toThrow(/permission|permiso/i);
    await expect(
      q(db, `insert into public.payments (payment_code, loan_id, installment_id, amount,
        principal_portion, profit_portion, balance_after, idempotency_key)
        values ('X', gen_random_uuid(), gen_random_uuid(), 1, 1, 0, 0, 'abcdefgh')`),
    ).rejects.toThrow(/permission|permiso/i);
  });

  it("un cobrador no ve la caja ni los gastos", async () => {
    await asUser(db, "22222222-2222-4222-8222-222222222222");
    const movements = await q(db, "select * from public.cash_movements");
    expect(movements).toHaveLength(0);
    const expenses = await q(db, "select * from public.expenses");
    expect(expenses).toHaveLength(0);
    await expect(q(db, "select * from public.report_pnl(current_date - 30, current_date)")).rejects.toThrow(
      /administrador/i,
    );
  });
});
