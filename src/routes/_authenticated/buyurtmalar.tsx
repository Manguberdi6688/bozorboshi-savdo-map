import { createFileRoute } from "@tanstack/react-router";
import { Lock, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Empty, Field, FormSheet, NumInput, PageTitle, Pill, SelectInput } from "@/components/kit";
import { AddShopButton } from "@/components/AddShop";
import { ReceiptDone, TelegramReceiptButton, useReceiptStaff } from "@/components/Receipt";
import { PaymentFields } from "@/components/money";
import { Button } from "@/components/ui/button";
import { ACCOUNT_LABEL, NO_PAY, creditAmount, toPayments, type CreditText } from "@/lib/accounts";
import { fmtDateTime, money, parseNum, som } from "@/lib/format";
import { canReturn, canUse, guard } from "@/lib/access";
import { checkSplit, returnedQty, splitReturn, waitsForOperator } from "@/lib/logic";
import { orderReceipt } from "@/lib/receipt";
import { ACCOUNTS, type Account, type Order } from "@/lib/types";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/buyurtmalar")({
  beforeLoad: ({ context }) => guard(context.me, "orders"),
  head: () => pageHead("Buyurtmalar", "Yangi buyurtma qo'shish va buyurtmalar tarixi."),
  component: OrdersPage,
});

type Line = { productId: string; qty: number; price: number };

function OrdersPage() {
  const { data } = useData();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [returnFor, setReturnFor] = useState<string | null>(null);
  const returnOrder = data.orders.find((o) => o.id === returnFor);
  // Vozvrat is a Rahbar-only feature: agents get neither the button nor the history.
  const mayReturn = canReturn(me.role);
  const receiptStaff = useReceiptStaff();
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "—";
  const agentName = (id: string | null) => id == null ? "Ofis" : (data.staff.find((s) => s.id === id)?.name ?? "—");

  return (
    <div>
      <PageTitle
        title="Buyurtmalar"
        subtitle={me.role === "agent" ? `Mening buyurtmalarim: ${data.orders.length} ta` : `Jami: ${data.orders.length} ta`}
        action={
          <Button onClick={() => setOpen(true)} className="h-11 rounded-xl px-4 font-semibold">
            <Plus /> Yangi buyurtma
          </Button>
        }
      />

      <AddShopButton className="mb-4 w-full" />

      {data.orders.length === 0 ? (
        <Empty>Hozircha buyurtmalar yo'q. Birinchi buyurtmani qo'shing.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.orders.map((o) => {
            const rest = o.total - o.paid;
            const returns = mayReturn ? data.returns.filter((r) => r.orderId === o.id) : [];
            const canStillReturn = o.items.some((it) => returnedQty(data, it.id) < it.qty);
            return (
              <li key={o.id}>
                <Card className="p-0">
                  <details className="group">
                    <summary className="cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-bold">{clientName(o.clientId)}</div>
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            №{o.number} · {fmtDateTime(o.date)}{o.deliveryStatus === "delivered" ? " · Topshirilgan" : o.deliveryStatus === "new" ? " · Tasdiq kutilmoqda" : <> · <Lock className="inline size-3 align-[-1px]" aria-hidden /> Tasdiqlangan</>}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold tabular">{som(o.total)}</div>
                          <div className="mt-1">
                            {rest === 0 ? (
                              <Pill tone="success">To'langan</Pill>
                            ) : o.paid === 0 ? (
                              <Pill tone="danger">Qarzga</Pill>
                            ) : (
                              <Pill tone="warning">Qisman</Pill>
                            )}
                          </div>
                        </div>
                      </div>
                    </summary>
                    <div className="border-t px-4 py-3 text-sm">
                      <ul className="space-y-1.5">
                        {o.items.map((it) => (
                          <li key={it.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                            <span className="truncate">
                              {it.name}{" "}
                              <span className="text-muted-foreground">
                                × {it.qty} {it.unit}
                              </span>
                            </span>
                            <span className="tabular">{money(it.qty * it.price)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 space-y-1 border-t pt-3 text-muted-foreground">
                        <div className="flex justify-between">
                          <span>Agent</span>
                          <span className="text-foreground">{agentName(o.agentId)}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span>Yetkazib berish</span>
                          <span className="text-right text-foreground">
                            {o.deliveredAt ? `Topshirildi · ${fmtDateTime(o.deliveredAt)}` : "Kutilmoqda"}
                          </span>
                        </div>
                        {ACCOUNTS.filter((a) => o.payments[a] > 0).map((a) => (
                          <div key={a} className="flex justify-between">
                            <span>{ACCOUNT_LABEL[a]}</span>
                            <span className="text-foreground tabular">{som(o.payments[a])}</span>
                          </div>
                        ))}
                        <div className="flex justify-between">
                          <span>Nasiya (qarzga yozilgan)</span>
                          <span className="text-foreground tabular">{som(rest)}</span>
                        </div>
                      </div>
                      <TelegramReceiptButton
                        className="mt-3"
                        text={orderReceipt({ order: o, client: data.clients.find((c) => c.id === o.clientId), staff: receiptStaff(o.agentId) })}
                      />
                      {mayReturn ? (
                        <div className="mt-3 border-t pt-3">
                          {returns.map((r) => (
                            <div key={r.id} className="mb-2 flex justify-between gap-3 text-muted-foreground">
                              <span className="min-w-0 truncate">Vozvrat · {fmtDateTime(r.date)}</span>
                              <span className="shrink-0 text-destructive tabular">−{som(r.total)}</span>
                            </div>
                          ))}
                          {canStillReturn && o.stockDeducted ? (
                            <Button
                              variant="outline"
                              onClick={() => setReturnFor(o.id)}
                              className="h-11 w-full rounded-xl bg-card font-semibold"
                            >
                              <Undo2 /> Vozvrat
                            </Button>
                          ) : o.stockDeducted ? (
                            <div className="text-center text-muted-foreground">Barcha tovarlar qaytarilgan</div>
                          ) : (
                            <div className="text-center text-muted-foreground">Vozvrat topshirilgandan keyin mumkin</div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Yangi buyurtma"
        description="Do'konni tanlang va tovarlarni qo'shing."
      >
        {open ? <OrderForm onDone={() => setOpen(false)} /> : null}
      </FormSheet>

      {mayReturn ? (
        <FormSheet
          open={returnOrder != null}
          onOpenChange={(o) => !o && setReturnFor(null)}
          title="Vozvrat"
          description={returnOrder ? `Buyurtma №${returnOrder.number} — ${clientName(returnOrder.clientId)}` : ""}
        >
          {returnOrder ? <ReturnForm key={returnOrder.id} order={returnOrder} onDone={() => setReturnFor(null)} /> : null}
        </FormSheet>
      ) : null}
    </div>
  );
}

function OrderForm({ onDone }: { onDone: () => void }) {
  const { data } = useData();
  const me = useMe();
  const actions = useActions();
  const run = useSubmit();
  const [clientId, setClientId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [pay, setPay] = useState(NO_PAY);
  const [credit, setCredit] = useState<CreditText>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Order | null>(null);
  const receiptStaff = useReceiptStaff();
  const mayPay = canUse(me, "payments");
  const mayPrice = canUse(me, "price_edit");
  const mayStock = canUse(me, "stock");

  const product = (id: string) => data.products.find((p) => p.id === id);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);

  function addLine() {
    const p = product(productId);
    const q = parseNum(qty);
    if (!p) {
      toast.error("Tovarni tanlang");
      return;
    }
    if (!(q > 0)) {
      toast.error("Miqdorni kiriting");
      return;
    }
    const already = lines.find((l) => l.productId === p.id)?.qty ?? 0;
    if (already + q > p.stock) {
      toast.error(`Omborda yetarli emas. Qoldiq: ${p.stock} ${p.unit}`);
      return;
    }
    setLines((ls) =>
      already > 0
        ? ls.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + q } : l))
        : [...ls, { productId: p.id, qty: q, price: p.salePrice }],
    );
    setProductId("");
    setQty("1");
  }

  function submit() {
    // An agent's orders are always their own; the database enforces the same.
    if (saving) return;
    const agent = me.role === "agent" ? me.id : agentId || null;
    setSaving(true);
    let created: Order | undefined;
    void run(
      async () => {
        if (mayPay) checkSplit(total, toPayments(pay), creditAmount(credit, total, toPayments(pay)));
        created = await actions.createOrder({ clientId, agentId: agent, items: lines.map((l) => ({ productId: l.productId, qty: l.qty, ...(mayPrice ? { price: l.price } : {}) })), payments: mayPay ? toPayments(pay) : toPayments(NO_PAY), needsConfirm: waitsForOperator(me.role, agent) });
      },
      "Buyurtma saqlandi",
      // Stay on a confirmation so the receipt can be sent; close only if the order is not on screen.
      () => (created ? setSaved(created) : onDone()),
    ).finally(() => setSaving(false));
  }

  if (saved) {
    return (
      <ReceiptDone
        title={`Buyurtma №${saved.number} saqlandi`}
        text={orderReceipt({ order: saved, client: data.clients.find((c) => c.id === saved.clientId), staff: receiptStaff(saved.agentId) })}
        onClose={onDone}
      />
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={saving} className="space-y-4" aria-busy={saving}>
      <Field label="Do'kon">
        <SelectInput value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">Do'konni tanlang</option>
          {data.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectInput>
      </Field>

      {me.role === "rahbar" ? (
        <Field label="Agent">
          <SelectInput value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            <option value="">Ofis (agentsiz)</option>
            {data.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </SelectInput>
        </Field>
      ) : null}

      <div className="rounded-2xl bg-secondary/60 p-3">
        <Field label="Tovar">
          <SelectInput value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Tovarni tanlang</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                {p.name} — {money(p.salePrice)} so'm{mayStock ? ` (qoldiq: ${p.stock})` : ""}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <Field label="Miqdori">
            <NumInput value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Button type="button" variant="outline" onClick={addLine} className="h-12 rounded-xl bg-card px-4 font-semibold">
            <Plus /> Qo'shish
          </Button>
        </div>
      </div>

      {lines.length > 0 ? (
        <ul className="divide-y rounded-2xl border">
          {lines.map((l) => {
            const p = product(l.productId);
            return (
              <li key={l.productId} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2 pr-1 pl-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{p?.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {l.qty} {p?.unit} × {money(l.price)}
                  </div>
                </div>
                {mayPrice ? <NumInput aria-label={`${p?.name ?? "Tovar"} — narx`} value={String(l.price)} onChange={(e) => setLines((ls) => ls.map((x) => x.productId === l.productId ? { ...x, price: parseNum(e.target.value) } : x))} className="w-28" /> : <span className="text-sm font-semibold tabular">{money(l.qty * l.price)}</span>}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${p?.name ?? "Tovar"}ni olib tashlash`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.productId !== l.productId))}
                  className="size-10 text-destructive"
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3 text-primary-foreground">
        <span className="text-sm opacity-80">Jami summa</span>
        <span className="text-xl font-extrabold tabular">{som(total)}</span>
      </div>

      {mayPay ? <div>
        <PaymentFields value={pay} onChange={setPay} due={total} restLabel="Yetmayapti" credit={{ value: credit, onChange: setCredit }} />
      </div> : <p className="text-sm text-muted-foreground">To'lov qabul qilish ruxsati yo'q. Buyurtma nasiyaga saqlanadi.</p>}

      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        {saving ? "Saqlanmoqda…" : "Buyurtmani saqlash"}
      </Button>
      </fieldset>
    </form>
  );
}

/** Rahbar only. Goods go back to the warehouse; their amount comes off the shop's debt. */
function ReturnForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const { data } = useData();
  const actions = useActions();
  const run = useSubmit();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [refundFrom, setRefundFrom] = useState<Account>("naqd");

  const debt = data.clients.find((c) => c.id === order.clientId)?.debt ?? 0;
  const typed = order.items.flatMap((it) => {
    const s = (qty[it.id] ?? "").trim();
    return s === "" ? [] : [{ itemId: it.id, qty: parseNum(s), price: it.price }];
  });
  const total = typed.reduce((s, it) => s + (it.qty > 0 ? it.qty * it.price : 0), 0);
  const { offDebt, refund } = splitReturn(total, debt);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () =>
            actions.processReturn({
              orderId: order.id,
              items: typed.map((it) => ({ itemId: it.itemId, qty: it.qty })),
              refundFrom,
            }),
          "Vozvrat saqlandi",
          onDone,
        );
      }}
    >
      <ul className="space-y-3">
        {order.items.map((it) => {
          const left = it.qty - returnedQty(data, it.id);
          return (
            <li key={it.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{it.name}</div>
                <div className="text-xs text-muted-foreground">
                  Qaytarish mumkin: {left} {it.unit} · {money(it.price)} so'm
                </div>
              </div>
              <NumInput
                aria-label={`${it.name} — qaytariladigan miqdor`}
                value={qty[it.id] ?? ""}
                disabled={left <= 0}
                onChange={(e) => setQty((q) => ({ ...q, [it.id]: e.target.value }))}
                placeholder="0"
              />
            </li>
          );
        })}
      </ul>

      <div className="space-y-1.5 rounded-2xl bg-muted px-4 py-3 text-sm">
        <div className="flex justify-between gap-3">
          <span>Vozvrat summasi</span>
          <span className="font-bold tabular">{som(total)}</span>
        </div>
        <div className="flex justify-between gap-3 text-muted-foreground">
          <span>Do'kon qarzidan ayiriladi</span>
          <span className="tabular">{som(offDebt)}</span>
        </div>
        {refund > 0 ? (
          <div className="flex justify-between gap-3 text-muted-foreground">
            <span>Do'konga qaytariladi</span>
            <span className="tabular">{som(refund)}</span>
          </div>
        ) : null}
      </div>

      {refund > 0 ? (
        <Field label="Pul qaysi hisobdan qaytariladi">
          <SelectInput value={refundFrom} onChange={(e) => setRefundFrom(ACCOUNTS.find((a) => a === e.target.value) ?? "naqd")}>
            {ACCOUNTS.map((a) => (
              <option key={a} value={a}>
                {ACCOUNT_LABEL[a]}
              </option>
            ))}
          </SelectInput>
        </Field>
      ) : null}

      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        Vozvratni saqlash
      </Button>
    </form>
  );
}
