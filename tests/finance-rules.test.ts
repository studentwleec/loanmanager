import { describe, expect, it } from "vitest";
import { allocatePayment, recognizedProfit } from "@/lib/finance/allocation";
import { calculateRenewal, minimumRenewalCapital, suggestRenewalCapital } from "@/lib/finance/renewal";

describe("allocatePayment", () => {
  const context = {
    capital: 1_000_000,
    profit: 300_000,
    principalPaid: 0,
    profitPaid: 0,
  };

  it("reparte proporcionalmente entre capital y ganancia", () => {
    const allocation = allocatePayment(130_000, context);
    expect(allocation.principal).toBe(100_000);
    expect(allocation.profit).toBe(30_000);
  });

  it("asigna los saldos exactos en el pago final", () => {
    const allocation = allocatePayment(300_000, {
      ...context,
      principalPaid: 1_000_000,
      profitPaid: 0,
    });
    expect(allocation).toEqual({ principal: 0, profit: 300_000 });
  });

  it("no permite sobrepagos", () => {
    expect(() => allocatePayment(1_300_001, context)).toThrow(/supera/);
    expect(() => allocatePayment(0, context)).toThrow();
    expect(() =>
      allocatePayment(1, { ...context, principalPaid: 1_000_000, profitPaid: 300_000 }),
    ).toThrow(/pagado/);
  });

  it("suma de porciones = total pagado en cualquier secuencia de pagos", () => {
    let principalPaid = 0;
    let profitPaid = 0;
    const payments = [13_001, 130_000, 99_999, 250_000, 500_000, 130_000, 177_000];
    let totalPaid = 0;

    for (const amount of payments) {
      const allocation = allocatePayment(amount, {
        ...context,
        principalPaid,
        profitPaid,
      });
      expect(allocation.principal + allocation.profit).toBe(amount);
      expect(allocation.principal).toBeGreaterThanOrEqual(0);
      expect(allocation.profit).toBeGreaterThanOrEqual(0);
      principalPaid += allocation.principal;
      profitPaid += allocation.profit;
      totalPaid += amount;
      expect(principalPaid).toBeLessThanOrEqual(context.capital);
      expect(profitPaid).toBeLessThanOrEqual(context.profit);
    }

    expect(totalPaid).toBe(1_300_000);
    expect(principalPaid).toBe(context.capital);
    expect(profitPaid).toBe(context.profit);
  });
});

describe("recognizedProfit", () => {
  it("reconoce la ganancia solo en proporción a lo cobrado", () => {
    expect(recognizedProfit(100_000, 30_000, 0, 130_000)).toBe(0);
    expect(recognizedProfit(100_000, 30_000, 65_000, 130_000)).toBe(15_000);
    expect(recognizedProfit(100_000, 30_000, 130_000, 130_000)).toBe(30_000);
  });
});

describe("calculateRenewal", () => {
  it("aplica las fórmulas de renovación", () => {
    const renewal = calculateRenewal({
      newCapital: 1_000_000,
      previousBalance: 300_000,
      contractRate: 0.1,
      profitRate: 0.3,
    });
    expect(renewal.contract).toBe(100_000);
    expect(renewal.profit).toBe(300_000);
    expect(renewal.totalDebt).toBe(1_300_000);
    expect(renewal.disbursed).toBe(600_000);
    expect(renewal.isViable).toBe(true);
  });

  it("rechaza capital insuficiente para cubrir el saldo y el contrato", () => {
    expect(() =>
      calculateRenewal({
        newCapital: 300_000,
        previousBalance: 300_000,
        contractRate: 0.1,
        profitRate: 0.3,
      }),
    ).toThrow(/no cubre/);
  });

  it("calcula el capital mínimo exacto", () => {
    const minimum = minimumRenewalCapital(300_000, 0.1);
    expect(minimum).toBe(333_333);
    expect(minimum - Math.round(minimum * 0.1)).toBeGreaterThanOrEqual(300_000);
    expect(
      minimum - 1 - Math.round((minimum - 1) * 0.1),
    ).toBeLessThan(300_000);
  });

  it("sugiere el capital anterior si es viable", () => {
    expect(suggestRenewalCapital(1_000_000, 300_000, 0.1)).toBe(1_000_000);
    expect(suggestRenewalCapital(200_000, 300_000, 0.1)).toBe(333_400);
  });
});
