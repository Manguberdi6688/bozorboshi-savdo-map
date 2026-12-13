import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown, PackageCheck, User } from "lucide-react";
import { useState } from "react";
import { Card, Empty, PageTitle, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { canUse, guard } from "@/lib/access";
import { ACCOUNT_LABEL } from "@/lib/accounts";
import { fmtDateTime, som } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { ordersByAgent } from "@/lib/logic";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";
import { ACCOUNTS, type Order } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/kelgan-buyurtmalar")({
  beforeLoad: ({ context }) => guard(context.me, "incoming"),
  head: () => pageHead("Kelib tushgan buyurtmalar", "Agentlar buyurtmalarini agent bo'yicha ko'rish, tasdiqlash va omborga yuborish."),
  component: IncomingPage,
});

/** "Naqd 50 000 so'm · Nasiya 20 000 so'm": how the order was paid. */
function paymentText(order: Order): string {
  const parts = ACCOUNTS.filter((a) => order.payments[a] > 0).map((a) => `${ACCOUNT_LABEL[a]} ${som(order.payments[a])}`);
  const rest = order.total - order.paid;
  if (rest > 0) parts.push(`Nasiya ${som(rest)}`);
  return parts.join(" · ") || "—";
}

function IncomingPage() {
  const { data } = useData();
  const me = useMe();
  const actions = useActions();
  const submit = useSubmit();
  // Confirming also releases the order to delivery, so the button needs both switches.
  const mayConfirm = canUse(me, "confirm_orders") && canUse(me, "dispatch");
  const [tab, setTab] = useState<"new" | "done">("new");
  const [busy, setBusy] = useState<string | null>(null);
  const client = (id: string) => data.clients.find((c) => c.id === id);

  const waiting = data.orders.filter((o) => o.deliveryStatus === "new");
  const shown = tab === "new" ? waiting : data.orders.filter((o) => o.deliveryStatus !== "new");
  const groups = ordersByAgent(shown);

  function confirm(order: Order) {
    if (busy) return;
    setBusy(order.id);
    void submit(() => actions.confirmOrder(order.id), `№${order.number} tasdiqlandi va omborga yuborildi`).finally(() => setBusy(null));
  }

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
                    const shop = client(order.clientId);
                    return (
                      <li key={order.id}>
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
                              <Pill tone="success">Topshirildi</Pill>
                            ) : (
                              <Pill tone="muted">Yetkazilmoqda</Pill>
                            )}
                          </div>

                          <ul className="mt-3 space-y-1.5 border-t pt-3 text-sm">
                            {order.items.map((item) => (
                              <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                                <span className="min-w-0 truncate">{item.name}</span>
                                <span className="font-semibold tabular">{item.qty} {item.unit}</span>
                              </li>
                            ))}
                          </ul>

                          <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
                            <div className="flex items-center justify-between gap-3 text-base font-bold">
                              <dt>Jami summa</dt><dd className="tabular">{som(order.total)}</dd>
                            </div>
                            <div className="flex justify-between gap-3 text-muted-foreground">
                              <dt className="shrink-0">To'lov turi</dt><dd className="text-right">{paymentText(order)}</dd>
                            </div>
                            <div className="flex justify-between gap-3 text-muted-foreground">
                              <dt className="shrink-0">Buyurtma vaqti</dt><dd className="text-right tabular">{fmtDateTime(order.date)}</dd>
                            </div>
                          </dl>

                          {order.deliveryStatus === "new" && mayConfirm ? (
                            <Button className="mt-4 h-11 w-full rounded-xl px-3 font-semibold" disabled={busy != null} onClick={() => confirm(order)}>
                              <PackageCheck /> {busy === order.id ? "Yuborilmoqda…" : "Tasdiqlash / Omborga yuborish"}
                            </Button>
                          ) : null}
                        </Card>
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
