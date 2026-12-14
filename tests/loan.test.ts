import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  addMonthsISO,
  diffDaysISO,
  endOfMonthISO,
  startOfWeekISO,
} from "@/lib/finance/dates";
import { calculateLoan, dueDateFor } from "@/lib/finance/loan";

const BASE = {
  contractRate: 0.1,
  profitRate: 0.3,
  installments: 10,
  frequency: "weekly" as const,
  firstDueDate: "2026-01-12",
};

describe("calculateLoan", () => {
  it("aplica las fórmulas obligatorias por defecto", () => {
    const math = calculateLoan({ ...BASE, capital: 1_000_000 });
    expect(math.contract).toBe(100_000);
    expect(math.profit).toBe(300_000);
    expect(math.totalDebt).toBe(1_300_000);
    expect(math.disbursed).toBe(900_000);
    expect(math.installmentAmounts).toEqual(Array(10).fill(130_000));
  });

  it("distribuye el redondeo y la suma de cuotas iguala la deuda", () => {
    const math = calculateLoan({ ...BASE, capital: 100_001 });
    expect(math.contract).toBe(10_000);
    expect(math.profit).toBe(30_000);
    expect(math.totalDebt).toBe(130_001);
    expect(math.installmentAmounts.reduce((a, b) => a + b, 0)).toBe(130_001);
    expect(math.installmentAmounts[0]).toBe(13_001);
    expect(math.minInstallment).toBe(13_000);
    expect(math.maxInstallment).toBe(13_001);
  });

  it("mantiene la suma exacta con tasas no redondas", () => {
    const math = calculateLoan({
      ...BASE,
      capital: 777_777,
      contractRate: 0.075,
      profitRate: 0.275,
    });
    const sum = math.installmentAmounts.reduce((a, b) => a + b, 0);
    expect(sum).toBe(math.totalDebt);
    expect(math.totalDebt).toBe(math.capital + math.profit);
    expect(math.disbursed).toBe(math.capital - math.contract);
  });

  it("calcula fechas semanales a partir de la primera cuota", () => {
    const math = calculateLoan({ ...BASE, capital: 500_000 });
    expect(math.schedule[0].dueDate).toBe("2026-01-12");
    expect(math.schedule[1].dueDate).toBe("2026-01-19");
    expect(math.schedule[9].dueDate).toBe("2026-03-16");
  });

  it("soporta frecuencias quincenal y mensual", () => {
    expect(dueDateFor("2026-01-31", 1, "monthly")).toBe("2026-02-28");
    expect(dueDateFor("2024-01-31", 1, "monthly")).toBe("2024-02-29");
    expect(dueDateFor("2026-01-01", 2, "biweekly")).toBe("2026-01-29");
  });

  it("rechaza términos inválidos", () => {
    expect(() => calculateLoan({ ...BASE, capital: 0 })).toThrow();
    expect(() => calculateLoan({ ...BASE, capital: 1000, installments: 0 })).toThrow();
    expect(() => calculateLoan({ ...BASE, capital: 1000, installments: 61 })).toThrow();
    expect(() => calculateLoan({ ...BASE, capital: 1000, contractRate: 1 })).toThrow();
    expect(() => calculateLoan({ ...BASE, capital: 1000, firstDueDate: "2026-02-30" })).toThrow();
  });

  it("nunca produce un desembolso negativo", () => {
    expect(() =>
      calculateLoan({ ...BASE, capital: 1000, contractRate: 0.99 }),
    ).not.toThrow();
    expect(() =>
      calculateLoan({ ...BASE, capital: 1, contractRate: 0.99 }),
    ).not.toThrow();
  });
});

describe("utilidades de fecha", () => {
  it("suma días y meses sin desbordes", () => {
    expect(addDaysISO("2026-12-28", 7)).toBe("2027-01-04");
    expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsISO("2026-01-31", 12)).toBe("2027-01-31");
    expect(diffDaysISO("2026-01-01", "2026-01-15")).toBe(14);
    expect(endOfMonthISO("2026-02-10")).toBe("2026-02-28");
  });

  it("calcula el lunes de la semana", () => {
    expect(startOfWeekISO("2026-11-26")).toBe("2026-11-23");
    expect(startOfWeekISO("2026-11-23")).toBe("2026-11-23");
    expect(startOfWeekISO("2026-11-29")).toBe("2026-11-23");
  });
});
