import { describe, expect, it } from "vitest";
import {
  applyRate,
  centsToInput,
  formatMoney,
  fromCents,
  parseMoneyInput,
  percentToRate,
  rateToPercent,
  roundHalfUp,
  splitEven,
  toCents,
} from "@/lib/finance/money";

describe("parseMoneyInput", () => {
  it("interpreta formatos latinos y anglosajones", () => {
    expect(parseMoneyInput("1,234.56")).toBe(123456);
    expect(parseMoneyInput("1.234,56")).toBe(123456);
    expect(parseMoneyInput("1234.56")).toBe(123456);
    expect(parseMoneyInput("1234")).toBe(123400);
    expect(parseMoneyInput("$1,234.56")).toBe(123456);
    expect(parseMoneyInput("RD$ 1 234,56")).toBe(123456);
    expect(parseMoneyInput("0.1")).toBe(10);
    expect(parseMoneyInput("0,1")).toBe(10);
  });

  it("rechaza entradas inválidas", () => {
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("   ")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput(".")).toBeNull();
    expect(parseMoneyInput(Number.NaN)).toBeNull();
  });

  it("acepta negativos entre paréntesis", () => {
    expect(parseMoneyInput("(1,000.00)")).toBe(-100000);
  });
});

describe("splitEven", () => {
  it("distribuye el redondeo sin perder centavos", () => {
    expect(splitEven(130001, 10)).toEqual([
      13001, 13000, 13000, 13000, 13000, 13000, 13000, 13000, 13000, 13000,
    ]);
    expect(splitEven(100, 3)).toEqual([34, 33, 33]);
    expect(splitEven(0, 5)).toEqual([0, 0, 0, 0, 0]);
  });

  it("siempre suma exactamente el total", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let i = 0; i < 500; i += 1) {
      const total = Math.floor(random() * 10_000_000);
      const count = 1 + Math.floor(random() * 60);
      const parts = splitEven(total, count);
      expect(parts).toHaveLength(count);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });

  it("rechaza cantidades inválidas", () => {
    expect(() => splitEven(100, 0)).toThrow();
    expect(() => splitEven(-1, 3)).toThrow();
  });
});

describe("redondeo y tasas", () => {
  it("redondea a la mitad hacia arriba", () => {
    expect(roundHalfUp(0.5)).toBe(1);
    expect(roundHalfUp(0.49)).toBe(0);
    expect(roundHalfUp(10.5)).toBe(11);
    expect(applyRate(9999, 0.1)).toBe(1000);
    expect(applyRate(100001, 0.1)).toBe(10000);
  });

  it("convierte unidades y centavos", () => {
    expect(toCents(1500.25)).toBe(150025);
    expect(fromCents(150025)).toBe(1500.25);
    expect(centsToInput(150025)).toBe("1500.25");
  });

  it("convierte porcentajes", () => {
    expect(percentToRate("30")).toBe(0.3);
    expect(percentToRate("10%")).toBe(0.1);
    expect(percentToRate("7,5")).toBe(0.075);
    expect(percentToRate("101")).toBeNull();
    expect(rateToPercent(0.3)).toBe("30");
    expect(rateToPercent(0.075)).toBe("7.5");
  });

  it("formatea moneda", () => {
    expect(formatMoney(123456, { symbol: "RD$", locale: "en-US" })).toBe("RD$ 1,234.56");
    expect(formatMoney(-5000, { symbol: "$", locale: "en-US" })).toBe("-$ 50.00");
  });
});
