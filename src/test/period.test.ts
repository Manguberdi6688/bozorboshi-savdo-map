import { describe, expect, it } from "vitest";
import { activePreset, creditSales, agentStats, inPeriod, normalizePeriod, periodBounds, periodLabel, presetPeriod, stockMoves, summarize } from "@/lib/period";
import type { CashOp, Order, ReturnDoc, Visit } from "@/lib/types";

const today = new Date(2026, 11, 16, 9, 30); // 16-dekabr 2026
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();
const order = (id: string, day: number, agentId: string | null, qty: number, more: Partial<Order> = {}): Order => ({
  id, number: 1, clientId: "c", agentId, date: at(day), total: qty * 12000, paid: 0, payments: { naqd: 0, karta: 0, bank: 0 },
  deliveryStatus: "confirmed", deliveredAt: null, expeditorId: null, stockDeducted: false,
  items: [{ id: `${id}-1`, productId: "p", name: "Shakar", unit: "kg", qty, price: 12000 }], ...more,
});
const cash = (id: string, day: number, type: CashOp["type"], amount: number): CashOp => ({ id, type, account: "naqd", amount, date: at(day), note: "x" });

describe("sana filtri", () => {
  it("tezkor tugmalar: Bugun, Kecha, Oxirgi 7 kun, Shu oy", () => {
    expect(presetPeriod("bugun", today)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
    expect(presetPeriod("kecha", today)).toEqual({ from: "2026-12-15", to: "2026-12-15" });
    expect(presetPeriod("hafta", today)).toEqual({ from: "2026-12-10", to: "2026-12-16" });
    expect(presetPeriod("oy", today)).toEqual({ from: "2026-12-01", to: "2026-12-16" });
    expect(activePreset({ from: "2026-12-15", to: "2026-12-15" }, today)).toBe("kecha");
    expect(activePreset({ from: "2026-12-10", to: "2026-12-10" }, today)).toBeNull();
  });

  it("sana tanlanmasa yoki noto'g'ri bo'lsa bugun, teskari oraliq to'g'rilanadi", () => {
    expect(normalizePeriod(undefined, undefined, today)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
    expect(normalizePeriod("2026-13-40", 5, today)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
    expect(normalizePeriod("2026-12-10", undefined, today)).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    expect(normalizePeriod("2026-12-14", "2026-12-10", today)).toEqual({ from: "2026-12-10", to: "2026-12-14" });
  });

  it("tanlangan kun 00:00 dan 23:59 gacha bo'lgan yozuvlarni oladi", () => {
    const day = { from: "2026-12-10", to: "2026-12-10" };
    expect(inPeriod(new Date(2026, 11, 10, 0, 0).toISOString(), day)).toBe(true);
    expect(inPeriod(new Date(2026, 11, 10, 23, 59, 59).toISOString(), day)).toBe(true);
    expect(inPeriod(new Date(2026, 11, 9, 23, 59, 59).toISOString(), day)).toBe(false);
    expect(inPeriod(new Date(2026, 11, 11, 0, 0).toISOString(), day)).toBe(false);
    expect(inPeriod(null, day)).toBe(false);
    const { start, end } = periodBounds(day);
    expect(new Date(start)).toEqual(new Date(2026, 11, 10));
    expect(new Date(end)).toEqual(new Date(2026, 11, 11));
    expect(periodLabel(day)).toBe("10.12.2026");
    expect(periodLabel({ from: "2026-12-10", to: "2026-12-16" })).toBe("10.12.2026 – 16.12.2026");
  });
});

describe("tanlangan davr hisobotlari", () => {
  const day = { from: "2026-12-10", to: "2026-12-10" };
  const orders = [order("a", 10, "a1", 2), order("b", 10, "a1", 1), order("c", 10, null, 3), order("d", 11, "a2", 5)];

  it("savdo, foyda, kirim va chiqim faqat tanlangan kun bo'yicha", () => {
    const ops = [cash("1", 10, "kirim", 30000), cash("2", 10, "chiqim", 7000), cash("3", 11, "chiqim", 99000)];
    expect(summarize(orders, ops, [{ id: "p", costPrice: 10000 }], day)).toEqual({
      orders: 3, sales: 72000, profit: 12000, expenses: 7000, income: 30000,
    });
    expect(summarize(orders, ops, [], { from: "2026-12-01", to: "2026-12-02" })).toEqual({ orders: 0, sales: 0, profit: 0, expenses: 0, income: 0 });
  });

  it("nasiyaga sotilgan summa: tanlangan kundagi buyurtmalarning to'lanmagan qismi", () => {
    const list = [order("a", 10, "a1", 2, { paid: 10000 }), order("b", 10, "a1", 1, { paid: 12000 }), order("d", 11, "a2", 5)];
    expect(creditSales(list, day)).toBe(14000);
    expect(creditSales(list, { from: "2026-12-11", to: "2026-12-11" })).toBe(60000);
  });

  it("har bir agentning buyurtmalari soni, summasi va tashriflari", () => {
    const visits: Visit[] = [
      { id: "v1", agentId: "a1", clientId: "c", time: at(10), result: "Buyurtma" },
      { id: "v2", agentId: "a2", clientId: "c", time: at(11), result: "Yopiq" },
    ];
    const rows = agentStats(orders, visits, day, ["a1", "a2"]);
    expect(rows.map((r) => [r.agentId, r.orders.length, r.total, r.visits.length])).toEqual([
      ["a1", 2, 36000, 1],
      [null, 1, 36000, 0],
      ["a2", 0, 0, 0],
    ]);
  });

  it("ombor harakati: topshirilgan buyurtma chiqim, vozvrat kirim", () => {
    const delivered = order("e", 8, "a1", 4, { deliveryStatus: "delivered", deliveredAt: at(10, 15), stockDeducted: true });
    const waiting = order("f", 10, "a1", 9);
    const back: ReturnDoc = { id: "r", orderId: "e", clientId: "c", date: at(10, 17), total: 12000, refund: 0, refundFrom: null, items: [{ itemId: "e-1", name: "Shakar", unit: "kg", qty: 1, price: 12000 }] };
    expect(stockMoves([delivered, waiting], [back], day).map((m) => [m.kind, m.qty, m.orderId])).toEqual([
      ["kirim", 1, "e"],
      ["chiqim", 4, "e"],
    ]);
    expect(stockMoves([delivered], [back], { from: "2026-12-08", to: "2026-12-08" })).toEqual([]);
  });
});
