import { describe, expect, it } from "vitest";
import { authHeader, holdingFrom } from "@/lib/trading212";

// Invented positions in the shape of GET /equity/positions.
const position = (currency: string | undefined, currentPrice: number, averagePricePaid: number) => ({
  instrument: { ticker: "EXMP_EQ", name: "Example plc", isin: "XX0000000001", currency },
  quantity: 10,
  currentPrice,
  averagePricePaid,
  createdAt: "2026-02-03T09:00:00Z",
});

describe("Trading 212 sign-in", () => {
  it("sends key and secret as Basic, and a key stored without a secret as it is", () => {
    expect(authHeader("key:secret")).toBe(`Basic ${Buffer.from("key:secret").toString("base64")}`);
    expect(authHeader("oldkey")).toBe("oldkey");
  });
});

describe("Trading 212 positions", () => {
  it("keeps the currency the share trades in", () => {
    expect(holdingFrom(position("USD", 150, 100))).toMatchObject({
      symbol: "EXMP_EQ", name: "Example plc", currency: "USD", currentPrice: 150, currentValue: 1500, unrealizedPnL: 500, unrealizedPnLPercent: 50,
    });
  });
  it("turns pence into pounds", () => {
    for (const code of ["GBX", "GBp"]) {
      const h = holdingFrom(position(code, 250, 200))!;
      expect(h.currency).toBe("GBP");
      expect(h.currentPrice).toBeCloseTo(2.5, 10);
      expect(h.currentValue).toBe(25);
      expect(h.unrealizedPnL).toBe(5);
    }
    expect(holdingFrom(position("GBP", 250, 200))!.currentValue).toBe(2500);
  });
  it("skips a position without a currency instead of calling it euro", () => {
    expect(holdingFrom(position(undefined, 1, 1))).toBeNull();
  });
});
