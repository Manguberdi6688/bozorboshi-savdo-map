// Uzbek names of the payment accounts, shared by every form and list.
import { parseNum } from "./format";
import type { Account, Payments } from "./types";

export const ACCOUNT_LABEL: Record<Account, string> = {
  naqd: "Naqd",
  karta: "Karta",
  bank: "Pul o'tkazish",
};

export const ACCOUNT_HINT: Record<Account, string> = {
  naqd: "Naqd pul",
  karta: "Click / Payme / Terminal",
  bank: "Perechisleniye",
};

/** What the person typed for each account in a payment form. */
export type PayText = Record<Account, string>;
export const NO_PAY: PayText = { naqd: "", karta: "", bank: "" };

/** The Nasiya field: null until the person touches it, and then it follows whatever is left unpaid. */
export type CreditText = string | null;

/** Amount written to debt: the typed value, or the unpaid rest of `due` while the field is untouched. */
export function creditAmount(credit: CreditText, due: number, paid: Payments): number {
  if (credit != null) return credit.trim() === "" ? 0 : parseNum(credit);
  const sum = paid.naqd + paid.karta + paid.bank;
  return Number.isFinite(sum) ? Math.max(0, due - sum) : 0;
}

/** Blank means nothing paid to that account; anything unreadable stays NaN so the rules reject it. */
export function toPayments(t: PayText): Payments {
  const n = (s: string) => (s.trim() === "" ? 0 : parseNum(s));
  return { naqd: n(t.naqd), karta: n(t.karta), bank: n(t.bank) };
}
