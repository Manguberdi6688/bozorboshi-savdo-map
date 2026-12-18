// Pure business rules. Every function returns a new Data and throws an Error
// (Uzbek message, shown to the user) when the operation is not allowed.
import { ACCOUNTS, type Account, type CashOp, type Client, type Data, type Order, type OrderItem, type Payments, type Product } from "./types";

export type Ctx = { now: string; id: () => string };

export type OrderInput = {
  clientId: string;
  agentId: string | null;
  items: { productId: string; qty: number; price?: number }[];
  /** Money received now, split by account. Whatever is not paid becomes nasiya (the shop's debt). */
  payments: Payments;
  /** Set from waitsForOperator: such an order starts as "new" instead of going straight to delivery. */
  needsConfirm?: boolean;
};

/** Only an order the Rahbar saves without an agent ("Ofis") skips the Operator; the database applies the same rule. */
export function waitsForOperator(role: string | null, agentId: string | null): boolean {
  return role !== "rahbar" || agentId !== null;
}

export type ReturnInput = {
  orderId: string;
  items: { itemId: string; qty: number }[];
  /** Account the difference leaves from when the return is worth more than the shop's debt. */
  refundFrom: Account;
};

export type ShopInput = {
  region: string;
  /** An existing shop to update, or null to add a new one. */
  clientId: string | null;
  name: string;
  pos: { lat: number; lng: number } | null;
  /** The agent registering the shop; it lands on their route as a visit. */
  agentId: string | null;
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Regions that already have shops, for the Hudud picker. */
export function shopRegions(data: Data): string[] {
  const seen = new Map<string, string>();
  for (const c of data.clients) {
    const r = c.region.trim();
    if (r && !seen.has(r.toLowerCase())) seen.set(r.toLowerCase(), r);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** "Do'kon qo'shish": adds a shop to a region, or updates the name and location of an existing one. */
export function registerShop(data: Data, input: ShopInput, ctx: Ctx): Data {
  const region = input.region.trim();
  const name = input.name.trim();
  if (!region) throw new Error("Hududni tanlang");
  if (!name) throw new Error("Do'kon nomini kiriting");
  if (input.clientId != null && !data.clients.some((c) => c.id === input.clientId)) {
    throw new Error("Do'kon topilmadi");
  }
  if (data.clients.some((c) => c.id !== input.clientId && same(c.region, region) && same(c.name, name))) {
    throw new Error("Bu hududda shu nomli do'kon bor");
  }
  const id = input.clientId ?? ctx.id();
  const pos = input.pos ?? {};
  return {
    ...data,
    clients:
      input.clientId == null
        ? [{ id, name, region, owner: "", address: "", phone: "", debt: 0, ...pos }, ...data.clients]
        : data.clients.map((c) => (c.id === id ? { ...c, name, region, ...pos } : c)),
    visits: input.agentId
      ? [{ id: ctx.id(), agentId: input.agentId, clientId: id, time: ctx.now, result: "Do'kon belgilandi" }, ...data.visits]
      : data.visits,
  };
}

function isPositive(n: number) {
  return Number.isFinite(n) && n > 0;
}

/** Sum of a split payment; throws when a part is not a valid amount. */
export function paymentTotal(p: Payments): number {
  let sum = 0;
  for (const a of ACCOUNTS) {
    const v = p[a];
    if (!Number.isFinite(v) || v < 0) throw new Error("To'lov summasi noto'g'ri");
    sum += v;
  }
  return sum;
}

/** Naqd + Karta + Pul o'tkazish + Nasiya must add up to the order total exactly. */
export function checkSplit(total: number, payments: Payments, credit: number): void {
  if (!Number.isFinite(credit) || credit < 0) throw new Error("Nasiya summasi noto'g'ri");
  const diff = Math.round(total - paymentTotal(payments) - credit);
  if (diff > 0) throw new Error(`To'lovlar jami summaga teng emas: ${diff} so'm yetmayapti`);
  if (diff < 0) throw new Error(`To'lovlar jami summaga teng emas: ${-diff} so'm ortiqcha`);
}

/** One cash entry per account that received money. */
function receipts(p: Payments, note: string, ctx: Ctx): CashOp[] {
  return ACCOUNTS.filter((a) => p[a] > 0).map((a) => ({
    id: ctx.id(),
    type: "kirim",
    account: a,
    amount: p[a],
    date: ctx.now,
    note,
  }));
}

export function createOrder(data: Data, input: OrderInput, ctx: Ctx): Data {
  const client = data.clients.find((c) => c.id === input.clientId);
  if (!client) throw new Error("Do'konni tanlang");
  if (input.items.length === 0) throw new Error("Kamida bitta tovar qo'shing");

  const wanted = new Map<string, number>();
  for (const it of input.items) {
    if (!isPositive(it.qty)) throw new Error("Tovar miqdori noto'g'ri");
    wanted.set(it.productId, (wanted.get(it.productId) ?? 0) + it.qty);
  }

  const items: OrderItem[] = [];
  for (const [productId, qty] of wanted) {
    const p = data.products.find((x) => x.id === productId);
    if (!p) throw new Error("Tovar topilmadi");
    if (qty > p.stock) {
      throw new Error(`"${p.name}" omborda yetarli emas (qoldiq: ${p.stock} ${p.unit})`);
    }
    const price = input.items.find((it) => it.productId === productId)?.price ?? p.salePrice;
    if (!isPositive(price)) throw new Error("Narx noto'g'ri");
    items.push({ id: ctx.id(), productId, name: p.name, unit: p.unit, qty, price });
  }

  const total = items.reduce((s, it) => s + it.qty * it.price, 0);
  const paid = paymentTotal(input.payments);
  if (paid > total) throw new Error("To'langan summa buyurtma summasidan oshmasligi kerak");

  const number = data.orderSeq + 1;
  const order: Order = {
    id: ctx.id(),
    number,
    clientId: client.id,
    agentId: input.agentId,
    date: ctx.now,
    items,
    total,
    paid,
    payments: { ...input.payments },
    deliveryStatus: input.needsConfirm ? "new" : "confirmed",
    deliveredAt: null,
    expeditorId: null,
    stockDeducted: false,
  };

  return {
    ...data,
    orderSeq: number,
    orders: [order, ...data.orders],
    clients: data.clients.map((c) =>
      c.id === client.id ? { ...c, debt: c.debt + (total - paid) } : c,
    ),
    cash: [...receipts(input.payments, `Buyurtma №${number} — ${client.name}`, ctx), ...data.cash],
    visits: input.agentId
      ? [
          {
            id: ctx.id(),
            agentId: input.agentId,
            clientId: client.id,
            time: ctx.now,
            result: "Buyurtma olindi",
          },
          ...data.visits,
        ]
      : data.visits,
  };
}

/** Delivery is idempotent and deducts each product once, when the goods are handed over. */
export function deliverOrder(data: Data, orderId: string, ctx: Ctx): Data {
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Buyurtma topilmadi");
  if (order.deliveryStatus === "delivered") return data;
  if (order.deliveryStatus === "new") throw new Error("Buyurtma hali tasdiqlanmagan");

  const wanted = new Map<string, number>();
  for (const item of order.items) wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + item.qty);
  const products = order.stockDeducted
    ? data.products
    : data.products.map((p) => {
        const qty = wanted.get(p.id);
        if (!qty) return p;
        if (qty > p.stock) throw new Error(`"${p.name}" omborda yetarli emas (qoldiq: ${p.stock} ${p.unit})`);
        return { ...p, stock: p.stock - qty };
      });
  // Delivery staff do not receive warehouse rows; the database still validates every product.
  if (!order.stockDeducted && data.products.length > 0) {
    for (const productId of wanted.keys()) {
      if (!data.products.some((p) => p.id === productId)) throw new Error("Tovar topilmadi");
    }
  }

  return {
    ...data,
    products,
    orders: data.orders.map((o) =>
      o.id === orderId ? { ...o, deliveryStatus: "delivered", deliveredAt: ctx.now, stockDeducted: true } : o,
    ),
  };
}

export type ConfirmInput = {
  /** Who delivers the order. Required as soon as the company has Ekspeditors. */
  expeditorId: string | null;
  /** New quantity per order line; 0 removes the line, lines left out keep theirs. */
  qty?: Record<string, number>;
};

/** An order's lines after the Operator's quantity changes. */
export function editedItems(order: Order, qty: Record<string, number>): OrderItem[] {
  return order.items.flatMap((it) => {
    const q = qty[it.id] ?? it.qty;
    if (!Number.isFinite(q) || q < 0) throw new Error("Tovar miqdori noto'g'ri");
    return q === 0 ? [] : [{ ...it, qty: q }];
  });
}

export function itemsTotal(items: Pick<OrderItem, "qty" | "price">[]): number {
  return items.reduce((s, it) => s + it.qty * it.price, 0);
}

/**
 * "Tasdiqlash": the Operator may first change quantities (total and the shop's debt follow), picks the
 * Ekspeditor, and the order is locked into the delivery queue. A confirmed order cannot be changed again.
 */
export function confirmOrder(data: Data, orderId: string, input: ConfirmInput = { expeditorId: null }): Data {
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Buyurtma topilmadi");
  if (order.deliveryStatus !== "new") throw new Error("Buyurtma allaqachon tasdiqlangan");
  if (input.expeditorId == null) {
    if (data.expeditors.length > 0) throw new Error("Ekspeditorni tanlang");
  } else if (!data.expeditors.some((e) => e.id === input.expeditorId)) {
    throw new Error("Ekspeditor topilmadi");
  }

  const items = editedItems(order, input.qty ?? {});
  if (items.length === 0) throw new Error("Buyurtmada kamida bitta tovar qolishi kerak");
  const wanted = new Map<string, number>();
  for (const it of items) wanted.set(it.productId, (wanted.get(it.productId) ?? 0) + it.qty);
  for (const [productId, qty] of wanted) {
    // People without the stock switch get no warehouse rows; the database checks stock for real.
    const p = data.products.find((x) => x.id === productId);
    if (p && qty > p.stock) throw new Error(`"${p.name}" omborda yetarli emas (qoldiq: ${p.stock} ${p.unit})`);
  }
  const total = itemsTotal(items);
  if (total < order.paid) throw new Error("Jami summa to'langan summadan kam bo'lmasligi kerak");
  const delta = total - order.total;

  return {
    ...data,
    orders: data.orders.map((o) =>
      o.id === orderId ? { ...o, items, total, deliveryStatus: "confirmed", expeditorId: input.expeditorId } : o,
    ),
    // A masked (zero) debt can not go below zero here; the database keeps the real balance.
    clients: data.clients.map((c) => (c.id === order.clientId ? { ...c, debt: Math.max(0, c.debt + delta) } : c)),
  };
}

/** Orders grouped by the agent who took them, biggest group first; orders with no agent come last. */
export function ordersByAgent(orders: Order[]): { agentId: string | null; orders: Order[]; total: number }[] {
  const groups = new Map<string | null, Order[]>();
  for (const o of orders) groups.set(o.agentId, [...(groups.get(o.agentId) ?? []), o]);
  return [...groups.entries()]
    .map(([agentId, list]) => ({ agentId, orders: list, total: list.reduce((s, o) => s + o.total, 0) }))
    .sort((a, b) => Number(a.agentId == null) - Number(b.agentId == null) || b.orders.length - a.orders.length);
}

/** Cash/card collected at delivery; zero or a partial amount leaves the rest on the shop's debt. */
export function collectDeliveryPayment(
  data: Data,
  orderId: string,
  payment: Pick<Payments, "naqd" | "karta">,
  ctx: Ctx,
): Data {
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Buyurtma topilmadi");
  if (order.deliveryStatus === "new") throw new Error("Buyurtma hali tasdiqlanmagan");
  const client = data.clients.find((c) => c.id === order.clientId);
  if (!client) throw new Error("Do'kon topilmadi");
  if (![payment.naqd, payment.karta].every((n) => Number.isFinite(n) && n >= 0)) {
    throw new Error("To'lov summasi noto'g'ri");
  }
  const amount = payment.naqd + payment.karta;
  if (amount > order.total - order.paid) throw new Error("To'lov buyurtmaning qolgan summasidan oshmasligi kerak");
  // A zero masked debt means the delivery role cannot see balances; Cloud performs the real debt check.
  if (amount > 0 && client.debt > 0 && amount > client.debt) throw new Error("To'lov do'kon qarzidan oshmasligi kerak");
  if (amount === 0) return data;
  const payments: Payments = { ...payment, bank: 0 };
  return {
    ...data,
    orders: data.orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            paid: o.paid + amount,
            payments: { ...o.payments, naqd: o.payments.naqd + payment.naqd, karta: o.payments.karta + payment.karta },
          }
        : o,
    ),
    clients: data.clients.map((c) => (c.id === client.id ? { ...c, debt: c.debt - amount } : c)),
    cash: [...receipts(payments, `Yetkazib berish to'lovi — buyurtma №${order.number} — ${client.name}`, ctx), ...data.cash],
  };
}

export function payDebt(data: Data, clientId: string, payments: Payments, ctx: Ctx): Data {
  const client = data.clients.find((c) => c.id === clientId);
  if (!client) throw new Error("Mijoz topilmadi");
  const amount = paymentTotal(payments);
  if (!isPositive(amount)) throw new Error("To'lov summasini kiriting");
  if (amount > client.debt) throw new Error("To'lov summasi qarzdan oshmasligi kerak");
  return {
    ...data,
    clients: data.clients.map((c) => (c.id === clientId ? { ...c, debt: c.debt - amount } : c)),
    cash: [...receipts(payments, `Qarz to'lovi — ${client.name}`, ctx), ...data.cash],
  };
}

/** How much of an order line has already come back. */
export function returnedQty(data: Data, itemId: string): number {
  let sum = 0;
  for (const r of data.returns) for (const it of r.items) if (it.itemId === itemId) sum += it.qty;
  return sum;
}

/** What a return of `total` does to a shop owing `debt`: first off the debt, the rest paid back. */
export function splitReturn(total: number, debt: number): { offDebt: number; refund: number } {
  const offDebt = Math.min(total, debt);
  return { offDebt, refund: total - offDebt };
}

/** Goods go back to stock and their amount comes off the shop's debt. */
export function processReturn(data: Data, input: ReturnInput, ctx: Ctx): Data {
  const order = data.orders.find((o) => o.id === input.orderId);
  if (!order) throw new Error("Buyurtma topilmadi");
  const client = data.clients.find((c) => c.id === order.clientId);
  if (!client) throw new Error("Mijoz topilmadi");
  if (!order.stockDeducted) throw new Error("Buyurtma topshirilgandan keyin vozvrat qilish mumkin");

  const wanted = new Map<string, number>();
  for (const it of input.items) {
    if (!isPositive(it.qty)) throw new Error("Tovar miqdori noto'g'ri");
    wanted.set(it.itemId, (wanted.get(it.itemId) ?? 0) + it.qty);
  }
  if (wanted.size === 0) throw new Error("Qaytariladigan tovar miqdorini kiriting");

  const back = new Map<string, number>();
  const items = [...wanted].map(([itemId, qty]) => {
    const line = order.items.find((x) => x.id === itemId);
    if (!line) throw new Error("Tovar bu buyurtmada topilmadi");
    const left = line.qty - returnedQty(data, itemId);
    if (qty > left) throw new Error(`"${line.name}" bo'yicha ko'pi bilan ${left} ${line.unit} qaytarish mumkin`);
    back.set(line.productId, (back.get(line.productId) ?? 0) + qty);
    return { itemId, name: line.name, unit: line.unit, qty, price: line.price };
  });

  const total = items.reduce((s, it) => s + it.qty * it.price, 0);
  const { offDebt, refund } = splitReturn(total, client.debt);

  return {
    ...data,
    returns: [
      {
        id: ctx.id(),
        orderId: order.id,
        clientId: client.id,
        date: ctx.now,
        items,
        total,
        refund,
        refundFrom: refund > 0 ? input.refundFrom : null,
      },
      ...data.returns,
    ],
    products: data.products.map((p) => {
      const q = back.get(p.id);
      return q ? { ...p, stock: p.stock + q } : p;
    }),
    clients: data.clients.map((c) => (c.id === client.id ? { ...c, debt: c.debt - offDebt } : c)),
    cash:
      refund > 0
        ? [
            {
              id: ctx.id(),
              type: "chiqim",
              account: input.refundFrom,
              amount: refund,
              date: ctx.now,
              note: `Vozvrat — buyurtma №${order.number} — ${client.name}`,
            },
            ...data.cash,
          ]
        : data.cash,
  };
}

export function addProduct(data: Data, input: Omit<Product, "id">, ctx: Ctx): Data {
  if (!input.name.trim()) throw new Error("Tovar nomini kiriting");
  if (!isPositive(input.salePrice)) throw new Error("Sotish narxini kiriting");
  if (!(input.costPrice >= 0) || !(input.stock >= 0)) throw new Error("Qiymatlar noto'g'ri");
  return {
    ...data,
    products: [{ ...input, name: input.name.trim(), id: ctx.id() }, ...data.products],
  };
}

/** Rahbar corrects a product: name, unit, prices and the quantity in the warehouse. */
export function updateProduct(data: Data, id: string, input: Omit<Product, "id">): Data {
  if (!data.products.some((p) => p.id === id)) throw new Error("Tovar topilmadi");
  if (!input.name.trim()) throw new Error("Tovar nomini kiriting");
  if (!isPositive(input.salePrice)) throw new Error("Sotish narxini kiriting");
  if (!(input.costPrice >= 0) || !(input.stock >= 0)) throw new Error("Qiymatlar noto'g'ri");
  return {
    ...data,
    products: data.products.map((p) => (p.id === id ? { ...input, name: input.name.trim(), id } : p)),
  };
}

/** Prixod: newly arrived goods are added on top of what is already in the warehouse. */
export function receiveStock(data: Data, id: string, qty: number): Data {
  if (!data.products.some((p) => p.id === id)) throw new Error("Tovar topilmadi");
  if (!isPositive(qty)) throw new Error("Kelgan miqdorni kiriting");
  return {
    ...data,
    products: data.products.map((p) => (p.id === id ? { ...p, stock: p.stock + qty } : p)),
  };
}

export function addClient(data: Data, input: Omit<Client, "id" | "debt">, ctx: Ctx): Data {
  if (!input.name.trim()) throw new Error("Do'kon nomini kiriting");
  return {
    ...data,
    clients: [{ ...input, name: input.name.trim(), debt: 0, id: ctx.id() }, ...data.clients],
  };
}

export function addCashOp(
  data: Data,
  input: { type: "kirim" | "chiqim"; account: Account; amount: number; note: string },
  ctx: Ctx,
): Data {
  if (!isPositive(input.amount)) throw new Error("Summani kiriting");
  if (!input.note.trim()) throw new Error("Izoh yozing");
  return {
    ...data,
    cash: [
      {
        id: ctx.id(),
        type: input.type,
        account: input.account,
        amount: input.amount,
        date: ctx.now,
        note: input.note.trim(),
      },
      ...data.cash,
    ],
  };
}

/** Balance of each account from the entries at hand (the database computes the same over all entries). */
export function accountBalances(data: Data): Payments {
  const b: Payments = { naqd: 0, karta: 0, bank: 0 };
  for (const c of data.cash) b[c.account] += c.type === "kirim" ? c.amount : -c.amount;
  return b;
}

export function totalDebt(data: Data): number {
  return data.clients.reduce((s, c) => s + c.debt, 0);
}
