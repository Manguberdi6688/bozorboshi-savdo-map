// Plain-text receipts (chek) sent to shop owners through Telegram. Pure functions, no I/O.
import { ACCOUNT_LABEL } from "./accounts";
import { fmtDateTime, money, som } from "./format";
import { ACCOUNTS, type Client, type Order, type Payments } from "./types";

/** Who served the shop, e.g. { role: "Agent", name: "Ali" }. */
export type ReceiptStaff = { role: string; name: string };

type Shop = Pick<Client, "name" | "region"> | undefined;

function head(title: string, shop: Shop, date: string): string[] {
  return [
    `🧾 ${title}`,
    `Do'kon: ${shop?.name || "—"}`,
    `Hudud: ${shop?.region.trim() || "—"}`,
    `Sana: ${fmtDateTime(date)}`,
  ];
}

function paidLines(payments: Payments): string[] {
  return ACCOUNTS.filter((a) => payments[a] > 0).map((a) => `  • ${ACCOUNT_LABEL[a]}: ${som(payments[a])}`);
}

const staffLines = (staff: ReceiptStaff[]) => staff.map((s) => `${s.role}: ${s.name}`);

/** Receipt for one order: goods, total, what was paid and what is still owed for it. */
export function orderReceipt(input: { order: Order; client: Shop; staff: ReceiptStaff[] }): string {
  const { order, client, staff } = input;
  const rest = Math.max(0, order.total - order.paid);
  return [
    ...head(`SavdoPro — buyurtma cheki №${order.number}`, client, order.date),
    ...(order.deliveredAt ? [`Topshirildi: ${fmtDateTime(order.deliveredAt)}`] : []),
    "",
    "Tovarlar:",
    ...order.items.map(
      (it, i) => `${i + 1}. ${it.name} — ${it.qty} ${it.unit} × ${money(it.price)} = ${som(it.qty * it.price)}`,
    ),
    "",
    `Jami summa: ${som(order.total)}`,
    `To'langan: ${som(order.paid)}`,
    ...paidLines(order.payments),
    `Qolgan qarz: ${som(rest)}`,
    ...(staff.length > 0 ? ["", ...staffLines(staff)] : []),
  ].join("\n");
}

/** Receipt for money received against a shop's debt (no goods). */
export function paymentReceipt(input: {
  client: Shop;
  date: string;
  payments: Payments;
  /** The shop's debt left after this payment. */
  remaining: number;
  staff: ReceiptStaff[];
}): string {
  const { client, date, payments, remaining, staff } = input;
  const paid = ACCOUNTS.reduce((s, a) => s + payments[a], 0);
  return [
    ...head("SavdoPro — to'lov cheki", client, date),
    "",
    `To'langan: ${som(paid)}`,
    ...paidLines(payments),
    `Qolgan qarz: ${som(Math.max(0, remaining))}`,
    ...(staff.length > 0 ? ["", ...staffLines(staff)] : []),
  ].join("\n");
}

/** Telegram's free share link: opens the chat picker with the receipt already typed in. */
export function telegramShareUrl(text: string): string {
  const cut = text.indexOf("\n");
  const first = cut < 0 ? text : text.slice(0, cut);
  const rest = cut < 0 ? "" : text.slice(cut + 1);
  // Telegram requires `url`; it sends "url\ntext", so the first line rides there and nothing is lost.
  return `https://t.me/share/url?url=${encodeURIComponent(first)}&text=${encodeURIComponent(rest)}`;
}
