import { describe, expect, it } from "vitest";
import {
  accountBalances,
  addCashOp,
  checkSplit,
  confirmOrder,
  editedItems,
  itemsTotal,
  createOrder,
  ordersByAgent,
  deliverOrder,
  payDebt,
  processReturn,
  receiveStock,
  updateProduct,
  registerShop,
  shopRegions,
  waitsForOperator,
  type Ctx,
} from "@/lib/logic";
import { EMPTY } from "@/lib/seed";
import type { Data, Payments } from "@/lib/types";

let n = 0;
const ctx: Ctx = { now: "2026-12-09T10:00:00.000Z", id: () => `t${++n}` };
const pay = (p: Partial<Payments> = {}): Payments => ({ naqd: 0, karta: 0, bank: 0, ...p });

const base: Data = {
  ...EMPTY,
  products: [
    { id: "p", name: "Shakar", unit: "kg", costPrice: 10000, salePrice: 12000, stock: 10 },
  ],
  clients: [
    { id: "c", name: "Baraka", region: "Chilonzor", owner: "", address: "", phone: "", debt: 0 },
  ],
};
const order = (qty: number, payments: Payments, from: Data = base) =>
  createOrder(
    from,
    { clientId: "c", agentId: null, items: [{ productId: "p", qty }], payments },
    ctx,
  );

describe("buyurtma", () => {
  it("an explicit sale price determines total, debt and payment validation", () => {
    const input = { clientId: "c", agentId: null, items: [{ productId: "p", qty: 2, price: 10000 }], payments: pay({ naqd: 15000 }) };
    const d = createOrder(base, input, ctx);
    expect(d.orders[0]?.total).toBe(20000);
    expect(d.clients[0]?.debt).toBe(5000);
    expect(() => createOrder(base, { ...input, payments: pay({ naqd: 21000 }) }, ctx)).toThrow();
    expect(() => createOrder(base, { ...input, items: [{ productId: "p", qty: 2, price: 0 }] }, ctx)).toThrow();
  });

  it("qoldiqni kamaytiradi, to'lanmagan qismini qarzga, to'langanini kassaga yozadi", () => {
    const d = order(4, pay({ naqd: 18000 }));
    expect(d.orders[0]?.total).toBe(48000);
    // Stock leaves the warehouse once, when the order is delivered.
    expect(d.products[0]?.stock).toBe(10);
    expect(deliverOrder(d, d.orders[0]?.id ?? "", ctx).products[0]?.stock).toBe(6);
    expect(d.clients[0]?.debt).toBe(30000);
    expect(accountBalances(d)).toEqual({ naqd: 18000, karta: 0, bank: 0 });
  });

  it("aralash to'lov: har bir qism o'z hisobiga, qolgani nasiyaga yoziladi", () => {
    const d = order(4, pay({ naqd: 10000, karta: 15000, bank: 8000 }));
    expect(accountBalances(d)).toEqual({ naqd: 10000, karta: 15000, bank: 8000 });
    expect(d.orders[0]?.paid).toBe(33000);
    expect(d.clients[0]?.debt).toBe(15000);
  });

  it("to'liq nasiya: kassaga hech narsa tushmaydi, hammasi qarzga yoziladi", () => {
    const d = order(4, pay());
    expect(d.cash).toEqual([]);
    expect(d.clients[0]?.debt).toBe(48000);
  });

  it("to'lovlar yig'indisi buyurtma summasidan oshishiga yo'l qo'ymaydi", () => {
    expect(() => order(4, pay({ naqd: 40000, karta: 9000 }))).toThrow();
  });

  it("ombordagi qoldiqdan ko'p sotishga yo'l qo'ymaydi", () => {
    expect(() => order(11, pay())).toThrow();
  });
});

describe("to'lov taqsimoti", () => {
  it("Naqd + Karta + Pul o'tkazish + Nasiya jami summaga teng bo'lishi shart", () => {
    expect(() => checkSplit(48000, pay({ naqd: 10000, karta: 15000, bank: 8000 }), 15000)).not.toThrow();
    expect(() => checkSplit(48000, pay(), 48000)).not.toThrow();
    expect(() => checkSplit(48000, pay({ naqd: 10000 }), 30000)).toThrow(/8000 so'm yetmayapti/);
    expect(() => checkSplit(48000, pay({ naqd: 40000 }), 10000)).toThrow(/2000 so'm ortiqcha/);
    expect(() => checkSplit(48000, pay({ naqd: 48000 }), NaN)).toThrow();
  });
});

describe("qarzni so'ndirish", () => {
  const withDebt = order(5, pay());

  it("qarzni kamaytiradi va kassaga kirim qiladi", () => {
    const d = payDebt(withDebt, "c", pay({ naqd: 25000 }), ctx);
    expect(d.clients[0]?.debt).toBe(35000);
    expect(accountBalances(d).naqd).toBe(25000);
  });

  it("aralash to'lovni hisoblar bo'yicha taqsimlaydi", () => {
    const d = payDebt(withDebt, "c", pay({ naqd: 5000, karta: 20000, bank: 10000 }), ctx);
    expect(d.clients[0]?.debt).toBe(25000);
    expect(accountBalances(d)).toEqual({ naqd: 5000, karta: 20000, bank: 10000 });
  });

  it("qarzdan ortiq to'lovni qabul qilmaydi", () => {
    expect(() => payDebt(withDebt, "c", pay({ naqd: 60000, bank: 1 }), ctx)).toThrow();
  });
});

describe("kassa", () => {
  it("har bir hisob qoldig'i alohida: kirim qo'shadi, chiqim ayiradi", () => {
    let d = addCashOp(base, { type: "kirim", account: "naqd", amount: 100000, note: "savdo" }, ctx);
    d = addCashOp(d, { type: "chiqim", account: "naqd", amount: 30000, note: "yoqilg'i" }, ctx);
    d = addCashOp(d, { type: "kirim", account: "karta", amount: 50000, note: "terminal" }, ctx);
    d = addCashOp(d, { type: "chiqim", account: "bank", amount: 20000, note: "ijara" }, ctx);
    expect(accountBalances(d)).toEqual({ naqd: 70000, karta: 50000, bank: -20000 });
  });
});

describe("vozvrat", () => {
  const placed = order(5, pay({ naqd: 20000 })); // jami 60 000, qarz 40 000
  const orderId = placed.orders[0]?.id ?? "";
  const sold = deliverOrder(placed, orderId, ctx); // topshirildi: qoldiq 5
  const line = sold.orders[0]?.items[0]?.id ?? "";
  const ret = (qty: number, from: Data = sold) =>
    processReturn(from, { orderId, items: [{ itemId: line, qty }], refundFrom: "karta" }, ctx);

  it("tovarni omborga qaytaradi va summasini do'kon qarzidan ayiradi", () => {
    const d = ret(2);
    expect(d.products[0]?.stock).toBe(7);
    expect(d.clients[0]?.debt).toBe(16000);
    expect(accountBalances(d)).toEqual({ naqd: 20000, karta: 0, bank: 0 });
  });

  it("qarzdan ortig'i tanlangan hisobdan do'konga qaytariladi, qarz manfiy bo'lmaydi", () => {
    const d = ret(5);
    expect(d.products[0]?.stock).toBe(10);
    expect(d.clients[0]?.debt).toBe(0);
    expect(accountBalances(d)).toEqual({ naqd: 20000, karta: -20000, bank: 0 });
  });

  it("sotilganidan ko'p qaytarishga yo'l qo'ymaydi, oldingi vozvratlarni ham hisoblaydi", () => {
    expect(() => ret(6)).toThrow();
    expect(() => ret(4, ret(2))).toThrow();
    expect(ret(3, ret(2)).products[0]?.stock).toBe(10);
  });
});

describe("do'kon qo'shish", () => {
  const pos = { lat: 41.3, lng: 69.2 };

  it("yangi do'kon hudud, nom va joylashuvi bilan ro'yxatga, agentning yo'nalishiga tushadi", () => {
    const d = registerShop(
      base,
      { region: "Yunusobod", clientId: null, name: " Oila ", pos, agentId: "a" },
      ctx,
    );
    expect(d.clients[0]).toMatchObject({
      name: "Oila",
      region: "Yunusobod",
      lat: 41.3,
      lng: 69.2,
      debt: 0,
    });
    expect(d.visits[0]).toMatchObject({ agentId: "a", clientId: d.clients[0]?.id });
    expect(shopRegions(d)).toEqual(["Chilonzor", "Yunusobod"]);
  });

  it("mavjud do'kon tanlansa nomi va joylashuvi yangilanadi, qarzi o'zgarmaydi", () => {
    const owing = order(5, pay());
    const d = registerShop(
      owing,
      { region: "Chilonzor", clientId: "c", name: "Baraka Market", pos, agentId: null },
      ctx,
    );
    expect(d.clients).toHaveLength(1);
    expect(d.clients[0]).toMatchObject({ name: "Baraka Market", lat: 41.3, debt: 60000 });
    expect(d.orders).toEqual(owing.orders);
    expect(d.cash).toEqual(owing.cash);
  });

  it("joylashuv qayta olinmasa mavjud do'kon koordinatalari saqlanadi", () => {
    const located = { ...base, clients: base.clients.map((c) => ({ ...c, ...pos })) };
    const d = registerShop(
      located,
      { region: "Chilonzor", clientId: "c", name: "Baraka Market", pos: null, agentId: "a" },
      ctx,
    );
    expect(d.clients[0]).toMatchObject({ name: "Baraka Market", lat: 41.3, lng: 69.2 });
    expect(d.visits[0]).toMatchObject({ agentId: "a", clientId: "c" });
  });

  it("hududsiz, nomsiz yoki shu hududda takroriy nomli do'konni qabul qilmaydi", () => {
    const add = (region: string, name: string) =>
      registerShop(base, { region, clientId: null, name, pos: null, agentId: null }, ctx);
    expect(() => add("", "Oila")).toThrow();
    expect(() => add("Chilonzor", " ")).toThrow();
    expect(() => add("chilonzor", "BARAKA")).toThrow();
    expect(add("Yunusobod", "Baraka").clients).toHaveLength(2);
  });
});

describe("operator tasdig'i", () => {
  const input = { clientId: "c", agentId: "a1", items: [{ productId: "p", qty: 1 }], payments: pay() };

  it("xodim buyurtmasi tasdiqlanmaguncha yetkazib berishga chiqmaydi", () => {
    const d = createOrder(base, { ...input, needsConfirm: true }, ctx);
    const id = d.orders[0]?.id ?? "";
    expect(d.orders[0]?.deliveryStatus).toBe("new");
    expect(() => deliverOrder(d, id, ctx)).toThrow("Buyurtma hali tasdiqlanmagan");
    const ok = confirmOrder(d, id);
    expect(ok.orders[0]?.deliveryStatus).toBe("confirmed");
    expect(() => confirmOrder(ok, id)).toThrow();
    expect(deliverOrder(ok, id, ctx).orders[0]?.deliveryStatus).toBe("delivered");
  });

  it("rahbar buyurtmasi darhol tasdiqlangan bo'ladi", () => {
    expect(createOrder(base, input, ctx).orders[0]?.deliveryStatus).toBe("confirmed");
  });

  it("rahbar agent tanlab saqlagan buyurtma ham operatorni kutadi, faqat agentsiz (Ofis) buyurtma kutmaydi", () => {
    expect(waitsForOperator("rahbar", null)).toBe(false);
    expect(waitsForOperator("rahbar", "a1")).toBe(true);
    expect(waitsForOperator("agent", "a1")).toBe(true);
    expect(waitsForOperator("ekspeditor", null)).toBe(true);
  });

  it("buyurtmalar agent bo'yicha guruhlanadi va summasi hisoblanadi", () => {
    let d = createOrder(base, { ...input, items: [{ productId: "p", qty: 2 }] }, ctx);
    d = createOrder(d, input, ctx);
    d = createOrder(d, { ...input, agentId: "a2" }, ctx);
    d = createOrder(d, { ...input, agentId: null }, ctx);
    expect(ordersByAgent(d.orders).map((g) => [g.agentId, g.orders.length, g.total])).toEqual([
      ["a1", 2, 36000],
      ["a2", 1, 12000],
      [null, 1, 12000],
    ]);
  });

  describe("tahrirlash va ekspeditorga biriktirish", () => {
    const eks = [{ id: "e1", name: "Olim" }];
    // 4 kg x 12 000 = 48 000, of which 12 000 paid in cash: debt 36 000.
    const placed = createOrder({ ...base, expeditors: eks }, { ...input, items: [{ productId: "p", qty: 4 }], payments: pay({ naqd: 12000 }), needsConfirm: true }, ctx);
    const id = placed.orders[0]?.id ?? "";
    const line = placed.orders[0]?.items[0]?.id ?? "";

    it("miqdor o'zgarsa jami summa va do'kon qarzi qayta hisoblanadi", () => {
      const d = confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: 3 } });
      expect(d.orders[0]).toMatchObject({ total: 36000, deliveryStatus: "confirmed", expeditorId: "e1" });
      expect(d.clients[0]?.debt).toBe(24000);
      expect(confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: 6 } }).clients[0]?.debt).toBe(60000);
    });

    it("ekspeditor tanlanmasa tasdiqlanmaydi", () => {
      expect(() => confirmOrder(placed, id, { expeditorId: null })).toThrow("Ekspeditorni tanlang");
      expect(() => confirmOrder(placed, id, { expeditorId: "x" })).toThrow("Ekspeditor topilmadi");
    });

    it("tasdiqlangan buyurtma qulflanadi: qayta tahrirlab bo'lmaydi", () => {
      const d = confirmOrder(placed, id, { expeditorId: "e1" });
      expect(() => confirmOrder(d, id, { expeditorId: "e1", qty: { [line]: 1 } })).toThrow("Buyurtma allaqachon tasdiqlangan");
    });

    it("ombordan ko'p, to'langandan kam yoki bo'sh buyurtmaga yo'l qo'ymaydi", () => {
      expect(() => confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: 11 } })).toThrow(/omborda yetarli emas/);
      expect(() => confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: 0.5 } })).toThrow(/to'langan summadan kam/);
      expect(() => confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: 0 } })).toThrow(/kamida bitta tovar/);
      expect(() => confirmOrder(placed, id, { expeditorId: "e1", qty: { [line]: -1 } })).toThrow();
    });

    it("0 kiritilgan qator olib tashlanadi, qolganlari saqlanadi", () => {
      const o = placed.orders[0];
      if (!o) throw new Error("no order");
      const two = { ...o, items: [...o.items, { ...o.items[0]!, id: "second", qty: 2 }] };
      const left = editedItems(two, { [line]: 0 });
      expect(left.map((it) => it.id)).toEqual(["second"]);
      expect(itemsTotal(left)).toBe(24000);
    });
  });
});

describe("warehouse edits", () => {
  it("prixod adds the arrived quantity on top of the existing stock", () => {
    const d = receiveStock(base, "p", 25);
    expect(d.products[0]?.stock).toBe(35);
  });

  it("prixod refuses zero or a negative quantity", () => {
    expect(() => receiveStock(base, "p", 0)).toThrow("Kelgan miqdorni kiriting");
    expect(() => receiveStock(base, "p", -3)).toThrow("Kelgan miqdorni kiriting");
  });

  it("editing changes the name, prices and quantity of that product", () => {
    const d = updateProduct(base, "p", { name: " Shakar 1 kg ", unit: "dona", costPrice: 11000, salePrice: 13500, stock: 4 });
    expect(d.products[0]).toEqual({ id: "p", name: "Shakar 1 kg", unit: "dona", costPrice: 11000, salePrice: 13500, stock: 4 });
  });

  it("editing refuses an empty name or a sale price of zero", () => {
    const p = { name: "Shakar", unit: "kg", costPrice: 10000, salePrice: 12000, stock: 10 };
    expect(() => updateProduct(base, "p", { ...p, name: " " })).toThrow("Tovar nomini kiriting");
    expect(() => updateProduct(base, "p", { ...p, salePrice: 0 })).toThrow("Sotish narxini kiriting");
  });
});
