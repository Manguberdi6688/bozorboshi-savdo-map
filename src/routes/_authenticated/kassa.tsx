import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, FormSheet, NumInput, PageTitle, SelectInput, TextInput } from "@/components/kit";
import { Balances } from "@/components/money";
import { Button } from "@/components/ui/button";
import { fmtDateTime, fmtTime, isSameDay, parseNum, som } from "@/lib/format";
import { guard } from "@/lib/access";
import { ACCOUNT_LABEL } from "@/lib/accounts";
import { ACCOUNTS, type Account } from "@/lib/types";
import { pageHead } from "@/lib/head";
import { useActions, useData, useSubmit } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/kassa")({
  beforeLoad: ({ context }) => guard(context.me, "cash"),
  head: () => pageHead("Kassa", "Kunlik kirim va chiqim amaliyotlari."),
  component: CashPage,
});

type Kind = "kirim" | "chiqim";

function CashPage() {
  const { data, ready } = useData();
  const [form, setForm] = useState<Kind | null>(null);
  const [all, setAll] = useState(false);
  const now = new Date();
  const today = ready ? data.cash.filter((c) => isSameDay(c.date, now)) : [];
  const sum = (k: Kind) => today.filter((c) => c.type === k).reduce((s, c) => s + c.amount, 0);
  const list = all ? data.cash : today;

  return (
    <div>
      <PageTitle title="Kassa" subtitle="Kirim va chiqim amaliyotlari" />

      <div className="rounded-2xl bg-brand p-4 text-primary-foreground shadow-card">
        <div className="text-xs font-medium opacity-80">Jami qoldiq</div>
        <div className="mt-1 text-3xl font-extrabold tabular">{som(data.balances.naqd + data.balances.karta + data.balances.bank)}</div>
      </div>

      <div className="mt-3">
        <Balances balances={data.balances} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card>
          <div className="text-xs text-muted-foreground">Bugungi kirim</div>
          <div className="mt-1 truncate font-extrabold text-success tabular">+{som(sum("kirim"))}</div>
        </Card>
        <Card>
          <div className="text-xs text-muted-foreground">Bugungi chiqim</div>
          <div className="mt-1 truncate font-extrabold text-destructive tabular">−{som(sum("chiqim"))}</div>
        </Card>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button onClick={() => setForm("kirim")} className="h-12 rounded-xl font-semibold">
          <ArrowDownLeft /> Kirim
        </Button>
        <Button onClick={() => setForm("chiqim")} variant="outline" className="h-12 rounded-xl bg-card font-semibold">
          <ArrowUpRight /> Chiqim
        </Button>
      </div>

      <div className="mt-6 mb-2 flex items-center justify-between gap-3">
        <h2 className="font-bold">Amaliyotlar</h2>
        <div className="flex rounded-full bg-muted p-1 text-sm font-medium">
          {[
            { v: false, t: "Bugun" },
            { v: true, t: "Hammasi" },
          ].map((o) => (
            <button
              key={o.t}
              type="button"
              aria-pressed={all === o.v}
              onClick={() => setAll(o.v)}
              className={`rounded-full px-3.5 py-1.5 ${all === o.v ? "bg-card shadow-xs" : "text-muted-foreground"}`}
            >
              {o.t}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <Empty>{all ? "Amaliyotlar yo'q" : "Bugun amaliyotlar yo'q"}</Empty>
      ) : (
        <Card className="divide-y p-0">
          {list.map((c) => (
            <div key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                  c.type === "kirim" ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
                }`}
              >
                {c.type === "kirim" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{c.note}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {ACCOUNT_LABEL[c.account]} · {all ? fmtDateTime(c.date) : fmtTime(c.date)}
                </div>
              </div>
              <span className={`text-sm font-bold tabular ${c.type === "kirim" ? "text-success" : "text-destructive"}`}>
                {c.type === "kirim" ? "+" : "−"}
                {som(c.amount)}
              </span>
            </div>
          ))}
        </Card>
      )}

      <FormSheet
        open={form != null}
        onOpenChange={(o) => !o && setForm(null)}
        title={form === "chiqim" ? "Chiqim" : "Kirim"}
        description={form === "chiqim" ? "Kassadan chiqarilgan pul." : "Kassaga tushgan pul."}
      >
        {form ? <CashForm key={form} kind={form} onDone={() => setForm(null)} /> : null}
      </FormSheet>
    </div>
  );
}

function CashForm({ kind, onDone }: { kind: Kind; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [account, setAccount] = useState<Account>("naqd");
  const actions = useActions();
  const run = useSubmit();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () => actions.addCashOp({ type: kind, account, amount: parseNum(amount), note }),
          kind === "kirim" ? "Kirim saqlandi" : "Chiqim saqlandi",
          onDone,
        );
      }}
    >
      <Field label="Hisob">
        <SelectInput value={account} onChange={(e) => setAccount(ACCOUNTS.find((a) => a === e.target.value) ?? "naqd")}>
          {ACCOUNTS.map((a) => (
            <option key={a} value={a}>
              {ACCOUNT_LABEL[a]}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Summa (so'm)">
        <NumInput value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
      </Field>
      <Field label="Izoh">
        <TextInput
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={kind === "kirim" ? "Masalan: naqd savdo" : "Masalan: yoqilg'i"}
        />
      </Field>
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        Saqlash
      </Button>
    </form>
  );
}
