import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { CurrentUser } from "@/lib/types";

let db: typeof import("@/lib/dev/db");
let write: typeof import("@/lib/dev/write");
let dir = "";
let admin: CurrentUser;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "lm-dev-"));
  process.env.DEV_DB = "sqlite";
  process.env.DEV_DB_PATH = path.join(dir, "test.db");
  process.env.DEV_ADMIN_EMAIL = "admin@test.local";
  process.env.DEV_ADMIN_PASSWORD = "admin1234";

  db = await import("@/lib/dev/db");
  write = await import("@/lib/dev/write");

  const row = db.devGet<{
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
  }>("select id, email, full_name, phone from users where role_code = 'admin'");

  if (!row) throw new Error("No se sembró el administrador local.");
  admin = {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role: "admin",
    role_id: 1,
    status: "active",
  };
});

afterAll(() => {
  db?.closeDevDb();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("modo SQLite de desarrollo", () => {
  it("crea un préstamo con cuotas que suman exactamente la deuda", () => {
    const clientId = write.devCreateClient(
      {
        fullName: "Cliente Local",
        phone: "8095550100",
        address: "Santo Domingo",
        notes: null,
        collectorId: null,
        status: "active",
      },
      admin,
    );

    const created = write.devCreateLoan(
      {
        clientId,
        capitalCents: 1_000_000,
        contractRate: 0.1,
        profitRate: 0.3,
        installments: 10,
        frequency: "weekly",
        startDate: "2026-01-05",
        firstDueDate: "2026-01-12",
        collectorId: null,
        notes: null,
      },
      admin,
    );

    const loan = db.devGet<{ total_debt: number; contract_amount: number; disbursed_amount: number }>(
      "select total_debt, contract_amount, disbursed_amount from loans where id = ?",
      created.id,
    );
    expect(loan?.total_debt).toBe(1_300_000);
    expect(loan?.contract_amount).toBe(100_000);
    expect(loan?.disbursed_amount).toBe(900_000);

    const installments = db.devAll<{ amount: number }>(
      "select amount from installments where loan_id = ?",
      created.id,
    );
    expect(installments).toHaveLength(10);
    expect(installments.reduce((sum, item) => sum + item.amount, 0)).toBe(1_300_000);

    const contractMovement = db.devGet<{ amount: number; direction: string }>(
      "select amount, direction from cash_movements where type = 'contract_income' and reference_id = ?",
      created.id,
    );
    expect(contractMovement?.amount).toBe(100_000);
    expect(contractMovement?.direction).toBe("none");
  });

  it("registra pagos parciales, evita sobrepagos y es idempotente", () => {
    const loan = db.devGet<{ id: string; total_debt: number }>(
      "select id, total_debt from loans order by created_at limit 1",
    );
    const installments = db.devAll<{ id: string; amount: number; paid_amount: number }>(
      "select id, amount, paid_amount from installments where loan_id = ? order by number",
      loan!.id,
    );
    const first = installments[0];
    const partial = 10_000;

    const payment = write.devRegisterPayment(
      {
        installmentId: first.id,
        amountCents: partial,
        method: "cash",
        notes: null,
        idempotencyKey: "test-idempotency-0001",
      },
      admin,
    );

    const again = write.devRegisterPayment(
      {
        installmentId: first.id,
        amountCents: partial,
        method: "cash",
        notes: null,
        idempotencyKey: "test-idempotency-0001",
      },
      admin,
    );
    expect(again.id).toBe(payment.id);

    const updated = db.devGet<{ paid_amount: number; status: string }>(
      "select paid_amount, status from installments where id = ?",
      first.id,
    );
    expect(updated?.paid_amount).toBe(partial);
    expect(updated?.status).toBe("partial");

    const stored = db.devGet<{ amount: number; principal_portion: number; profit_portion: number }>(
      "select amount, principal_portion, profit_portion from payments where id = ?",
      payment.id,
    );
    expect(stored?.amount).toBe(partial);
    expect((stored?.principal_portion ?? 0) + (stored?.profit_portion ?? 0)).toBe(partial);

    expect(() =>
      write.devRegisterPayment(
        {
          installmentId: first.id,
          amountCents: first.amount - partial + 1,
          method: "cash",
          notes: null,
          idempotencyKey: "test-idempotency-0002",
        },
        admin,
      ),
    ).toThrow(/supera el balance de la cuota/);

    // Completa la cuota y paga hasta la cuota 8 para poder renovar.
    write.devRegisterPayment(
      {
        installmentId: first.id,
        amountCents: first.amount - partial,
        method: "cash",
        notes: null,
        idempotencyKey: "test-idempotency-0003",
      },
      admin,
    );

    for (let index = 1; index < 8; index += 1) {
      const item = installments[index];
      write.devRegisterPayment(
        {
          installmentId: item.id,
          amountCents: item.amount,
          method: "cash",
          notes: null,
          idempotencyKey: `test-idempotency-${100 + index}`,
        },
        admin,
      );
    }

    const paidCount = db.devGet<{ n: number }>(
      "select count(*) as n from installments where loan_id = ? and status = 'paid'",
      loan!.id,
    );
    expect(paidCount?.n).toBe(8);
  });

  it("renueva el préstamo liquidando el saldo anterior y creando uno vinculado", () => {
    const loan = db.devGet<{ id: string; total_debt: number; loan_number: string }>(
      "select id, total_debt, loan_number from loans where status = 'active' limit 1",
    );
    if (!loan) throw new Error("No hay préstamo activo para renovar.");

    const paid = db.devGet<{ total: number }>(
      "select coalesce(sum(amount), 0) as total from payments where loan_id = ? and status = 'active'",
      loan.id,
    );
    const expectedBalance = loan.total_debt - Number(paid?.total ?? 0);

    const renewal = write.devRenewLoan(
      {
        loanId: loan.id,
        newCapitalCents: 1_200_000,
        firstDueDate: "2026-04-06",
        notes: "Renovación de prueba",
      },
      admin,
    );

    const oldLoan = db.devGet<{ status: string; settled_balance: number }>(
      "select status, settled_balance from loans where id = ?",
      loan.id,
    );
    expect(oldLoan?.status).toBe("settled");
    expect(oldLoan?.settled_balance).toBe(expectedBalance);

    const newLoan = db.devGet<{ status: string; parent_loan_id: string; total_debt: number }>(
      "select status, parent_loan_id, total_debt from loans where id = ?",
      renewal.id,
    );
    expect(newLoan?.status).toBe("active");
    expect(newLoan?.parent_loan_id).toBe(loan.id);
    expect(newLoan?.total_debt).toBe(1_560_000);

    const record = db.devGet<{ previous_balance: number }>(
      "select previous_balance from renewals where original_loan_id = ?",
      loan.id,
    );
    expect(record?.previous_balance).toBe(expectedBalance);

    const openOld = db.devAll<{ status: string }>(
      "select status from installments where loan_id = ? and status <> 'paid'",
      loan.id,
    );
    expect(openOld.every((item) => item.status === "settled")).toBe(true);
  });
});
