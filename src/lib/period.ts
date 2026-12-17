// The Rahbar's date filter: pure helpers for the chosen days and the reports built from them.
// Days are calendar days in the device's time zone, written "YYYY-MM-DD".
import type { CashOp, Order, Product, ReturnDoc, Visit } from "./types";

export type Period = { from: string; to: string };
export type Preset = "bugun" | "kecha" | "hafta" | "oy";

export const PRESETS: { key: Preset; label: string }[] = [
  { key: "bugun", label: "Bugun" },
  { key: "kecha", label: "Kecha" },
  { key: "hafta", label: "Oxirgi 7 kun" },
  { key: "oy", label: "Shu oy" },
];

export const NOTHING_FOUND = "Ushbu sanada ma'lumot topilmadi";

const p2 = (n: number) => String(n).padStart(2, "0");
export const dayOf = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** Local midnight of a "YYYY-MM-DD" day, or null when the text is not a real day. */
export function parseDay(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dayOf(d) === s ? d : null;
}

function shift(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function presetPeriod(preset: Preset, today: Date): Period {
  const t = dayOf(today);
  if (preset === "kecha") {
    const y = dayOf(shift(today, -1));
    return { from: y, to: y };
  }
  if (preset === "hafta") return { from: dayOf(shift(today, -6)), to: t };
  if (preset === "oy") return { from: dayOf(new Date(today.getFullYear(), today.getMonth(), 1)), to: t };
  return { from: t, to: t };
}

/** The quick button that matches the chosen days, if any. */
export function activePreset(period: Period, today: Date): Preset | null {
  for (const { key } of PRESETS) {
    const p = presetPeriod(key, today);
    if (p.from === period.from && p.to === period.to) return key;
  }
  return null;
}

/** What the address bar holds, made safe: missing or broken days mean today, a reversed range is swapped. */
export function normalizePeriod(from: unknown, to: unknown, today: Date): Period {
  const a = parseDay(from);
  const b = parseDay(to);
  if (!a && !b) return presetPeriod("bugun", today);
  const first = a ?? b;
  const last = b ?? a;
  if (!first || !last) return presetPeriod("bugun", today);
  return first <= last ? { from: dayOf(first), to: dayOf(last) } : { from: dayOf(last), to: dayOf(first) };
}

/** From 00:00 of the first day up to (not including) 00:00 after the last day. */
export function periodBounds(period: Period): { start: string; end: string } {
  const a = parseDay(period.from) ?? new Date();
  const b = parseDay(period.to) ?? a;
  return { start: a.toISOString(), end: shift(b, 1).toISOString() };
}

export function inPeriod(iso: string | null, period: Period): boolean {
  if (!iso) return false;
  const day = dayOf(new Date(iso));
  return day >= period.from && day <= period.to;
}

const dmy = (day: string) => day.split("-").reverse().join(".");

/** "16.12.2026" or "10.12.2026 – 16.12.2026" */
export function periodLabel(period: Period): string {
  return period.from === period.to ? dmy(period.from) : `${dmy(period.from)} – ${dmy(period.to)}`;
}

export type Summary = {
  orders: number;
  /** Total of the orders saved in the period. */
  sales: number;
  /** Sales minus what the sold goods cost at today's purchase prices. */
  profit: number;
  /** Money that left the accounts in the period. */
  expenses: number;
  /** Money that came into the accounts in the period. */
  income: number;
};

export function summarize(orders: Order[], cash: CashOp[], products: Pick<Product, "id" | "costPrice">[], period: Period): Summary {
  const cost = new Map(products.map((p) => [p.id, p.costPrice]));
  const mine = orders.filter((o) => inPeriod(o.date, period));
  const sales = mine.reduce((s, o) => s + o.total, 0);
  const goods = mine.reduce((s, o) => s + o.items.reduce((x, it) => x + (cost.get(it.productId) ?? 0) * it.qty, 0), 0);
  const moved = cash.filter((c) => inPeriod(c.date, period));
  const sum = (type: CashOp["type"]) => moved.filter((c) => c.type === type).reduce((s, c) => s + c.amount, 0);
  return { orders: mine.length, sales, profit: sales - goods, expenses: sum("chiqim"), income: sum("kirim") };
}

/** Part of the period's sales that was not paid at the time: sold on credit (nasiya). */
export function creditSales(orders: Order[], period: Period): number {
  return orders.filter((o) => inPeriod(o.date, period)).reduce((s, o) => s + Math.max(0, o.total - o.paid), 0);
}

export type AgentStat = { agentId: string | null; orders: Order[]; total: number; visits: Visit[] };

/** One row per agent who saved an order or made a visit in the period, biggest sales first; "Ofis" orders have no agent. */
export function agentStats(orders: Order[], visits: Visit[], period: Period, agentIds: string[] = []): AgentStat[] {
  const rows = new Map<string | null, AgentStat>();
  const row = (agentId: string | null) => {
    let r = rows.get(agentId);
    if (!r) {
      r = { agentId, orders: [], total: 0, visits: [] };
      rows.set(agentId, r);
    }
    return r;
  };
  for (const id of agentIds) row(id);
  for (const o of orders) {
    if (!inPeriod(o.date, period)) continue;
    const r = row(o.agentId);
    r.orders.push(o);
    r.total += o.total;
  }
  for (const v of visits) if (inPeriod(v.time, period)) row(v.agentId).visits.push(v);
  return [...rows.values()].sort((a, b) => b.total - a.total || b.visits.length - a.visits.length);
}

export type StockMove = {
  id: string;
  kind: "kirim" | "chiqim";
  time: string;
  name: string;
  unit: string;
  qty: number;
  /** The order the goods left with, or the order they came back from. */
  orderId: string;
};

/** Goods that left the warehouse (delivered orders) and came back (returns) in the period, newest first. */
export function stockMoves(orders: Order[], returns: ReturnDoc[], period: Period): StockMove[] {
  const moves: StockMove[] = [];
  for (const o of orders) {
    // Stock leaves on delivery; older orders took it when they were saved.
    const time = o.deliveredAt ?? (o.stockDeducted ? o.date : null);
    if (!time || !inPeriod(time, period)) continue;
    for (const it of o.items) moves.push({ id: `o-${it.id}`, kind: "chiqim", time, name: it.name, unit: it.unit, qty: it.qty, orderId: o.id });
  }
  for (const r of returns) {
    if (!inPeriod(r.date, period)) continue;
    r.items.forEach((it, i) => moves.push({ id: `r-${r.id}-${i}`, kind: "kirim", time: r.date, name: it.name, unit: it.unit, qty: it.qty, orderId: r.orderId }));
  }
  return moves.sort((a, b) => b.time.localeCompare(a.time));
}
