import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, Lock, Truck, User } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, NumInput, PageTitle, Pill, SelectInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { canUse, guard } from "@/lib/access";
import { ACCOUNT_LABEL } from "@/lib/accounts";
import { fmtDateTime, parseNum, som } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { itemsTotal, ordersByAgent } from "@/lib/logic";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";
import { ACCOUNTS, type Client, type Order } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/kelgan-buyurtmalar")({
  beforeLoad: ({ context }) => guard(context.me, "incoming"),
  head: () => pageHead("Kelib tushgan buyurtmalar", "Agentlar buyurtmalarini agent bo'yicha ko'rish, tasdiqlash va omborga yuborish."),
  component: IncomingPage,
});

/** "Naqd 50 000 so'm · Nasiya 20 000 so'm": how the order was paid. */
function paymentText(order: Order, total: number): string {
  const parts = ACCOUNTS.filter((a) => order.payments[a] > 0).map((a) => `${ACCOUNT_LABEL[a]} ${som(order.payments[a])}`);
  const rest = total - order.paid;
  if (rest > 0) parts.push(`Nasiya ${som(rest)}`);
  return parts.join(" · ") || "—";
}

function IncomingPage() {
  const { data } = useData();
  const me = useMe();
  // Confirming also releases the order to delivery, so the button needs both switches.
  const mayConfirm = canUse(me, "confirm_orders") && canUse(me, "dispatch");
  const [tab, setTab] = useState<"new" | "done">("new");
  const client = (id: string) => data.clients.find((c) => c.id === id);

  const waiting = data.orders.filter((o) => o.deliveryStatus === "new");
  const shown = tab === "new" ? waiting : data.orders.filter((o) => o.deliveryStatus !== "new");
  const groups = ordersByAgent(shown);

  return (
    <div>
      <PageTitle title="Kelib tushgan buyurtmalar" subtitle={`${waiting.length} ta buyurtma tasdiqlashni kutmoqda`} />

      <div className="mb-5 grid grid-cols-2 rounded-xl bg-muted p-1" aria-label="Buyurtmalar holati">
        {(["new", "done"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${tab === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
          >
            {value === "new" ? "Yangi buyurtmalar" : "Tasdiqlanganlar"}
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <Empty>{tab === "new" ? "Tasdiqlashni kutayotgan buyurtmalar yo'q" : "Hozircha tasdiqlangan buyurtmalar yo'q"}</Empty>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const name = group.agentId == null ? "Agentsiz buyurtmalar" : (data.agentNames[group.agentId] ?? "Agent");
            return (
              <details key={group.agentId ?? "none"} open className="group rounded-2xl border bg-secondary/35">
                <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <User className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-bold">{name}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {group.orders.length} ta buyurtma · {som(group.total)}
                    </span>
                  </span>
                  <ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <ul className="space-y-3 px-3 pb-3">
                  {group.orders.map((order) => {
                    return (
                      <li key={order.id}>
                        <OrderCard order={order} shop={client(order.clientId)} mayConfirm={mayConfirm} />
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Typed quantity of a line: untouched lines keep theirs, an empty box is not a number. */
function typedQty(text: string | undefined, fallback: number): number {
  if (text == null) return fallback;
  return text.trim() === "" ? NaN : parseNum(text);
}

function OrderCard({ order, shop, mayConfirm }: { order: Order; shop: Client | undefined; mayConfirm: boolean }) {
  const { data } = useData();
  const actions = useActions();
  const submit = useSubmit();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [expeditorId, setExpeditorId] = useState("");
  const [saving, setSaving] = useState(false);
  const editable = order.deliveryStatus === "new" && mayConfirm;
  const lines = order.items.map((item) => ({ item, qty: editable ? typedQty(qty[item.id], item.qty) : item.qty }));
  const total = itemsTotal(lines.map((l) => ({ qty: l.qty > 0 ? l.qty : 0, price: l.item.price })));
  const expeditor = data.expeditors.find((e) => e.id === order.expeditorId);

  function confirm() {
    if (saving) return;
    const changed = Object.fromEntries(lines.filter((l) => l.qty !== l.item.qty).map((l) => [l.item.id, l.qty]));
    setSaving(true);
    void submit(
      () => actions.confirmOrder(order.id, { expeditorId: expeditorId || null, qty: changed }),
      `№${order.number} tasdiqlandi va ekspeditorga yuborildi`,
    ).finally(() => setSaving(false));
  }

  return (
    <Card>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold">{shop?.name ?? "Do'kon topilmadi"}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            Hudud: {shop?.region || "belgilanmagan"} · №{order.number}
          </p>
        </div>
        {order.deliveryStatus === "new" ? (
          <Pill tone="warning">Yangi</Pill>
        ) : order.deliveryStatus === "delivered" ? (
          <Pill tone="success"><Lock className="mr-1 size-3" aria-hidden /> Topshirildi</Pill>
        ) : (
          <Pill tone="muted"><Lock className="mr-1 size-3" aria-hidden /> Tasdiqlangan</Pill>
        )}
      </div>

      <fieldset disabled={saving} aria-busy={saving} className="min-w-0">
        <ul className="mt-3 space-y-2 border-t pt-3 text-sm">
          {lines.map(({ item, qty: q }) => (
            <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <span className="min-w-0">
                <span className="block truncate">{item.name}</span>
                {editable ? (
                  <span className="block truncate text-xs text-muted-foreground tabular">
                    {som(item.price)} × {item.unit} = {som(q > 0 ? q * item.price : 0)}
                  </span>
                ) : null}
              </span>
              {editable ? (
                <NumInput
                  aria-label={`${item.name} — miqdor`}
                  value={qty[item.id] ?? String(item.qty)}
                  onChange={(e) => setQty((old) => ({ ...old, [item.id]: e.target.value }))}
                  className="h-10 w-20 px-2 text-center font-semibold"
                />
              ) : (
                <span className="font-semibold tabular">{item.qty} {item.unit}</span>
              )}
            </li>
          ))}
        </ul>
        {editable ? <p className="mt-2 text-xs text-muted-foreground">Miqdorni o'zgartirish mumkin. 0 kiritilsa, tovar buyurtmadan olib tashlanadi.</p> : null}

        <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex items-center justify-between gap-3 text-base font-bold">
            <dt>Jami summa</dt><dd className="tabular">{som(total)}</dd>
          </div>
          {total !== order.total ? (
            <div className="flex justify-between gap-3 text-muted-foreground">
              <dt className="shrink-0">Avvalgi summa</dt><dd className="text-right tabular line-through">{som(order.total)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 text-muted-foreground">
            <dt className="shrink-0">To'lov turi</dt><dd className="text-right">{paymentText(order, total)}</dd>
          </div>
          <div className="flex justify-between gap-3 text-muted-foreground">
            <dt className="shrink-0">Buyurtma vaqti</dt><dd className="text-right tabular">{fmtDateTime(order.date)}</dd>
          </div>
          {order.deliveryStatus !== "new" ? (
            <div className="flex justify-between gap-3 text-muted-foreground">
              <dt className="flex shrink-0 items-center gap-1"><Truck className="size-4" aria-hidden /> Ekspeditor</dt>
              <dd className="min-w-0 truncate text-right text-foreground">{expeditor?.name ?? "Biriktirilmagan"}</dd>
            </div>
          ) : null}
        </dl>

        {editable ? (
          <div className="mt-4 space-y-3">
            <Field label="Ekspeditorga biriktirish">
              <SelectInput value={expeditorId} onChange={(e) => setExpeditorId(e.target.value)} disabled={data.expeditors.length === 0}>
                <option value="">{data.expeditors.length === 0 ? "Ekspeditor hisoblari yo'q" : "Ekspeditorni tanlang"}</option>
                {data.expeditors.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </SelectInput>
            </Field>
            <Button className="h-11 w-full rounded-xl px-3 font-semibold" onClick={confirm}>
              <Lock /> {saving ? "Tasdiqlanmoqda…" : "Tasdiqlash"}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </Card>
  );
}
