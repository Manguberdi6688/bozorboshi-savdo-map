import { createFileRoute } from "@tanstack/react-router";
import { Check, CreditCard, MapPin, PackageCheck, Phone, Truck } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, FormSheet, NumInput, PageTitle, Pill } from "@/components/kit";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ReceiptDone, TelegramReceiptButton, useReceiptStaff } from "@/components/Receipt";
import { canUse, guard } from "@/lib/access";
import { fmtDateTime, parseNum, som } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { orderReceipt } from "@/lib/receipt";
import { useActions, useData, useSubmit } from "@/lib/store";
import type { Client, Order } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/yetkazib-berish")({
  beforeLoad: ({ context }) => guard(context.me, "delivery"),
  head: () => pageHead("Yetkazib berish", "Buyurtmalarni hududlar bo'yicha topshirish va yetkazib berish to'lovlarini qabul qilish."),
  component: DeliveryPage,
});

function mapHref(client: Client): string {
  if (client.lat != null && client.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${client.lat},${client.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${client.address}, ${client.region}`)}`;
}

function DeliveryPage() {
  const { data } = useData();
  const actions = useActions();
  const submit = useSubmit();
  const me = useMe();
  const mayDeliver = canUse(me, "delivery");
  const mayPay = canUse(me, "payments");
  const mayRoute = canUse(me, "routes");
  const [tab, setTab] = useState<"active" | "delivered">("active");
  const [paymentFor, setPaymentFor] = useState<string | null>(null);
  const receiptStaff = useReceiptStaff();
  const paymentOrder = data.orders.find((o) => o.id === paymentFor);
  const client = (id: string) => data.clients.find((c) => c.id === id);

  const active = data.orders
    // Orders still waiting for the Operator are not in the delivery queue.
    .filter((o) => o.deliveryStatus !== "new" && (o.deliveryStatus === "confirmed" || o.paid < o.total))
    .sort((a, b) => {
      const region = (client(a.clientId)?.region ?? "").localeCompare(client(b.clientId)?.region ?? "");
      return region || Date.parse(a.date) - Date.parse(b.date);
    });
  const delivered = data.orders
    .filter((o) => o.deliveryStatus === "delivered")
    .sort((a, b) => Date.parse(b.deliveredAt ?? b.date) - Date.parse(a.deliveredAt ?? a.date));
  const shown = tab === "active" ? active : delivered;
  const groups = new Map<string, Order[]>();
  for (const order of shown) {
    const region = client(order.clientId)?.region.trim() || "Hudud belgilanmagan";
    groups.set(region, [...(groups.get(region) ?? []), order]);
  }

  return (
    <div>
      <PageTitle
        title="Yetkazib berish"
        subtitle={tab === "active" ? `${active.length} ta buyurtma · ${groups.size} ta hudud` : `${delivered.length} ta topshirilgan buyurtma`}
      />

      <div className="mb-5 grid grid-cols-2 rounded-xl bg-muted p-1" aria-label="Yetkazib berish holati">
        {(["active", "delivered"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${tab === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
          >
            {value === "active" ? "Faol buyurtmalar" : "Topshirilganlar"}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty>{tab === "active" ? "Yetkaziladigan yoki to'lovi qolgan buyurtmalar yo'q" : "Hozircha topshirilgan buyurtmalar yo'q"}</Empty>
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([region, orders]) => (
            <section key={region}>
              <h2 className="mb-2 flex items-center gap-2 font-bold">
                <MapPin className="size-4 text-primary" /> {region}
                <span className="text-xs font-normal text-muted-foreground">{orders.length} ta</span>
              </h2>
              <ul className="space-y-3">
                {orders.map((order) => {
                  const shop = client(order.clientId);
                  const rest = Math.max(0, order.total - order.paid);
                  return (
                    <li key={order.id}>
                      <Card>
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-lg font-bold">{shop?.name ?? "Do'kon topilmadi"}</h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">Buyurtma №{order.number} · {shop?.region || "Hudud yo'q"}</p>
                          </div>
                          {order.deliveryStatus === "delivered" ? (
                            <Pill tone={rest > 0 ? "warning" : "success"}>{rest > 0 ? "To'lov qoldig'i" : "Topshirildi"}</Pill>
                          ) : (
                            <Pill tone="muted">Yetkazilmoqda</Pill>
                          )}
                        </div>

                        <div className="mt-3 space-y-2 border-t pt-3 text-sm">
                          {shop?.phone ? (
                            <a href={`tel:${shop.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 font-medium text-primary">
                              <Phone className="size-4 shrink-0" /> {shop.phone}
                            </a>
                          ) : (
                            <div className="flex items-center gap-2 text-muted-foreground"><Phone className="size-4" /> Telefon ko'rsatilmagan</div>
                          )}
                          {shop && !mayRoute && shop.address ? (
                            <div className="flex items-start gap-2 text-muted-foreground">
                              <MapPin className="mt-0.5 size-4 shrink-0" /> <span>{shop.address}</span>
                            </div>
                          ) : shop && mayRoute && (shop.address || (shop.lat != null && shop.lng != null)) ? (
                            <a href={mapHref(shop)} target="_blank" rel="noreferrer" className="flex items-start gap-2 text-primary">
                              <MapPin className="mt-0.5 size-4 shrink-0" />
                              <span>{shop.address || "Do'kon joylashuvini xaritada ochish"}</span>
                            </a>
                          ) : (
                            <div className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-4" /> Manzil ko'rsatilmagan</div>
                          )}
                        </div>

                        <ul className="mt-3 space-y-1.5 border-t pt-3 text-sm">
                          {order.items.map((item) => (
                            <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                              <span className="min-w-0 truncate">{item.name} <span className="text-muted-foreground">× {item.qty} {item.unit}</span></span>
                              <span className="tabular">{som(item.qty * item.price)}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 space-y-1 border-t pt-3 text-sm">
                          <div className="flex items-center justify-between gap-3 text-base font-bold">
                            <span>Jami summa</span><span className="tabular">{som(order.total)}</span>
                          </div>
                          <div className="flex justify-between gap-3 text-muted-foreground"><span>To'langan</span><span className="tabular">{som(order.paid)}</span></div>
                          {rest > 0 ? <div className="flex justify-between gap-3 text-destructive"><span>Nasiya / qoldiq</span><span className="font-semibold tabular">{som(rest)}</span></div> : null}
                          {order.deliveredAt ? <div className="flex justify-between gap-3 text-muted-foreground"><span>Topshirilgan vaqt</span><span className="text-right tabular">{fmtDateTime(order.deliveredAt)}</span></div> : null}
                        </div>

                        {tab === "active" ? (
                          <div className={`mt-4 grid gap-2 ${mayDeliver && mayPay && order.deliveryStatus === "confirmed" && rest > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
                            {mayDeliver && order.deliveryStatus === "confirmed" ? (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button className="h-11 rounded-xl px-3 font-semibold"><PackageCheck /> Topshirildi</Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Buyurtma topshirildimi?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      №{order.number} buyurtma topshirilgan deb belgilanadi va tovarlar ombor qoldig'idan bir marta ayiriladi.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Bekor qilish</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => void submit(() => actions.deliverOrder(order.id), "Buyurtma topshirildi")}>Ha, topshirildi</AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            ) : null}
                            {mayPay && rest > 0 ? (
                              <Button variant="secondary" className="h-11 rounded-xl px-3 font-semibold" onClick={() => setPaymentFor(order.id)}>
                                <CreditCard /> To'lov qabul qilish
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                        <TelegramReceiptButton
                          className="mt-2"
                          text={orderReceipt({ order, client: shop, staff: receiptStaff(order.agentId) })}
                        />
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <FormSheet
        open={paymentOrder != null}
        onOpenChange={(open) => !open && setPaymentFor(null)}
        title="To'lov qabul qilish"
        description={paymentOrder ? `Buyurtma №${paymentOrder.number} · ${client(paymentOrder.clientId)?.name ?? ""}` : ""}
      >
        {paymentOrder ? <DeliveryPaymentForm key={paymentOrder.id} order={paymentOrder} shop={client(paymentOrder.clientId)} onDone={() => setPaymentFor(null)} /> : null}
      </FormSheet>
    </div>
  );
}

function DeliveryPaymentForm({ order, shop, onDone }: { order: Order; shop: Client | undefined; onDone: () => void }) {
  const receiptStaff = useReceiptStaff();
  // The order as it stands after the payment just saved; set once, so live refreshes cannot double-count.
  const [done, setDone] = useState<Order | null>(null);
  const actions = useActions();
  const submit = useSubmit();
  const [naqd, setNaqd] = useState("");
  const [karta, setKarta] = useState("");
  const [saving, setSaving] = useState(false);
  const due = Math.max(0, order.total - order.paid);
  const amount = (value: string) => value.trim() === "" ? 0 : parseNum(value);
  const paid = amount(naqd) + amount(karta);
  const rest = due - paid;

  function save() {
    if (saving) return;
    setSaving(true);
    const got = { naqd: amount(naqd), karta: amount(karta) };
    const after: Order = {
      ...order,
      paid: order.paid + paid,
      payments: { ...order.payments, naqd: order.payments.naqd + got.naqd, karta: order.payments.karta + got.karta },
    };
    void submit(
      () => actions.collectDeliveryPayment(order.id, got),
      paid > 0 ? "To'lov saqlandi" : "Qolgan summa nasiyada qoldi",
      () => (paid > 0 ? setDone(after) : onDone()),
    ).finally(() => setSaving(false));
  }

  if (done) {
    return (
      <ReceiptDone
        title="To'lov saqlandi"
        text={orderReceipt({ order: done, client: shop, staff: receiptStaff(done.agentId) })}
        onClose={onDone}
      />
    );
  }

  return (
    <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset disabled={saving} className="space-y-4" aria-busy={saving}>
        <div className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3 text-primary-foreground">
          <span className="text-sm opacity-80">Qabul qilinadigan summa</span><span className="text-xl font-extrabold tabular">{som(due)}</span>
        </div>
        <Field label="Naqd (so'm)"><NumInput value={naqd} onChange={(e) => setNaqd(e.target.value)} placeholder="0" /></Field>
        <Button type="button" variant="secondary" className="h-10 w-full rounded-xl" onClick={() => { setNaqd(String(due - amount(karta))); setKarta(""); }}>
          <Truck /> Hammasini naqd qabul qilish
        </Button>
        <Field label="Karta (so'm)"><NumInput value={karta} onChange={(e) => setKarta(e.target.value)} placeholder="0" /></Field>
        <Button type="button" variant="secondary" className="h-10 w-full rounded-xl" onClick={() => { setKarta(String(due - amount(naqd))); setNaqd(""); }}>
          <CreditCard /> Hammasini kartaga qabul qilish
        </Button>
        <div className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${rest < 0 ? "bg-destructive-soft text-destructive" : "bg-muted"}`}>
          <span>{rest < 0 ? "Ortiqcha kiritildi" : "Nasiyada qoladi"}</span><span className="font-bold tabular">{som(Math.abs(rest))}</span>
        </div>
        <p className="text-xs text-muted-foreground">Naqd va kartani aralash kiritish mumkin. 0 saqlansa, buyurtmaning butun qoldig'i do'kon qarzida qoladi.</p>
        <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
          <Check /> {saving ? "Saqlanmoqda…" : "To'lovni saqlash"}
        </Button>
      </fieldset>
    </form>
  );
}
