// Money pieces shared by the order, debt, cash and dashboard pages.
import { Card, NumInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { ACCOUNT_HINT, ACCOUNT_LABEL, creditAmount, toPayments, type CreditText, type PayText } from "@/lib/accounts";
import { som } from "@/lib/format";
import { ACCOUNTS, type Account, type Payments } from "@/lib/types";

/**
 * Split payment: one amount per account; what is left of `due` is shown under `restLabel`.
 * With `credit`, Nasiya is a fourth editable row and the summary shows whether the rows add up to `due`.
 */
export function PaymentFields({
  value,
  onChange,
  due,
  restLabel,
  credit,
}: {
  value: PayText;
  onChange: (v: PayText) => void;
  due: number;
  restLabel: string;
  credit?: { value: CreditText; onChange: (v: CreditText) => void };
}) {
  const p = toPayments(value);
  const part = (a: Account) => (Number.isFinite(p[a]) ? p[a] : 0);
  const sum = ACCOUNTS.reduce((s, a) => s + part(a), 0);
  // A typed Nasiya amount is part of the split; an untouched one just follows the rest.
  const typedCredit = credit?.value != null ? creditAmount(credit.value, due, p) : 0;
  const owed = Number.isFinite(typedCredit) ? typedCredit : 0;
  const rest = due - sum - (credit ? creditAmount(credit.value, due, p) || 0 : 0);
  const fill = (a: Account) => onChange({ ...value, [a]: String(Math.max(0, due - owed - (sum - part(a)))) });

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 text-sm font-medium">To'lov turi (aralash to'lash mumkin)</legend>
      {ACCOUNTS.map((a) => (
        <div key={a} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="block min-w-0">
            <span className="mb-1 block truncate text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{ACCOUNT_LABEL[a]}</span> · {ACCOUNT_HINT[a]}
            </span>
            <NumInput
              aria-label={`${ACCOUNT_LABEL[a]} (so'm)`}
              value={value[a]}
              onChange={(e) => onChange({ ...value, [a]: e.target.value })}
              placeholder="0"
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            aria-label={`Qolganini ${ACCOUNT_LABEL[a]} bilan to'lash`}
            className="h-12 rounded-xl px-3"
            onClick={() => fill(a)}
          >
            Qolgani
          </Button>
        </div>
      ))}
      {credit ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="block min-w-0">
            <span className="mb-1 block truncate text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Nasiya</span> · Qarzga yoziladi
            </span>
            <NumInput
              aria-label="Nasiya (so'm)"
              value={credit.value ?? String(Math.max(0, due - sum))}
              onChange={(e) => credit.onChange(e.target.value)}
              placeholder="0"
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            aria-label="Qolganini nasiyaga yozish"
            className="h-12 rounded-xl px-3"
            onClick={() => credit.onChange(String(Math.max(0, due - sum)))}
          >
            Qolgani
          </Button>
        </div>
      ) : null}
      <div
        className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm ${
          rest < 0 ? "bg-destructive-soft text-destructive" : "bg-muted"
        }`}
      >
        <span className="min-w-0 truncate font-medium">{rest < 0 ? "Ortiqcha kiritildi" : credit && rest === 0 ? "Jami summaga teng" : restLabel}</span>
        <span className="shrink-0 font-bold tabular">{som(Math.abs(rest))}</span>
      </div>
    </fieldset>
  );
}

/** The three account balances, side by side with their names. */
export function Balances({ balances }: { balances: Payments }) {
  return (
    <Card className="divide-y p-0">
      {ACCOUNTS.map((a) => (
        <div key={a} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">{ACCOUNT_LABEL[a]}</div>
            <div className="truncate text-xs text-muted-foreground">{ACCOUNT_HINT[a]}</div>
          </div>
          <div className={`font-extrabold tabular ${balances[a] < 0 ? "text-destructive" : ""}`}>{som(balances[a])}</div>
        </div>
      ))}
    </Card>
  );
}
