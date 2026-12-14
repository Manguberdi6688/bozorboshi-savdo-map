import { describe, expect, it } from "vitest";
import { fmtDateTime } from "@/lib/format";
import { orderReceipt, paymentReceipt, telegramShareUrl } from "@/lib/receipt";
import type { Order } from "@/lib/types";

const date = "2026-12-13T11:21:00.000Z";
const shop = { name: "Baraka", region: "Chilonzor" };
const order: Order = {
  id: "o", number: 12, clientId: "c", agentId: "a", date,
  items: [
    { id: "i1", productId: "p1", name: "Shakar", unit: "kg", qty: 4, price: 12000 },
    { id: "i2", productId: "p2", name: "Un", unit: "qop", qty: 1, price: 250000 },
  ],
  total: 298000, paid: 100000, payments: { naqd: 60000, karta: 40000, bank: 0 },
  deliveryStatus: "confirmed", deliveredAt: null, expeditorId: null, stockDeducted: false,
};

describe("chek", () => {
  it("order receipt lists shop, region, date, goods, total, paid, remaining debt and staff", () => {
    expect(orderReceipt({ order, client: shop, staff: [{ role: "Agent", name: "Ali" }] })).toBe(
      [
        "🧾 SavdoPro — buyurtma cheki №12",
        "Do'kon: Baraka",
        "Hudud: Chilonzor",
        `Sana: ${fmtDateTime(date)}`,
        "",
        "Tovarlar:",
        "1. Shakar — 4 kg × 12 000 = 48 000 so'm",
        "2. Un — 1 qop × 250 000 = 250 000 so'm",
        "",
        "Jami summa: 298 000 so'm",
        "To'langan: 100 000 so'm",
        "  • Naqd: 60 000 so'm",
        "  • Karta: 40 000 so'm",
        "Qolgan qarz: 198 000 so'm",
        "",
        "Agent: Ali",
      ].join("\n"),
    );
  });

  it("payment receipt shows the amount paid and the shop's remaining debt", () => {
    const text = paymentReceipt({
      client: shop, date, payments: { naqd: 50000, karta: 0, bank: 25000 }, remaining: 123000,
      staff: [{ role: "Ekspeditor", name: "Vali" }],
    });
    expect(text).toContain("To'langan: 75 000 so'm");
    expect(text).toContain("Qolgan qarz: 123 000 so'm");
    expect(text).toContain("Ekspeditor: Vali");
    expect(text).not.toContain("Tovarlar");
  });

  it("the Telegram link carries the whole receipt", () => {
    const text = orderReceipt({ order, client: shop, staff: [] });
    const url = new URL(telegramShareUrl(text));
    expect(url.origin + url.pathname).toBe("https://t.me/share/url");
    expect(`${url.searchParams.get("url")}\n${url.searchParams.get("text")}`).toBe(text);
  });
});
