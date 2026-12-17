import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronRight, HandCoins, ShoppingCart, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { AddShopButton } from "@/components/AddShop";
import { Card, Empty, PageTitle, Pill } from "@/components/kit";
import { Balances } from "@/components/money";
import { PeriodFilter } from "@/components/PeriodFilter";
import { dayKey, fmtDate, fmtTime, KUN_QISQA, longDate, money, shortMoney, som } from "@/lib/format";
import { canUse, guard } from "@/lib/access";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { totalDebt } from "@/lib/logic";
import { creditSales, dayOf, inPeriod, normalizePeriod, NOTHING_FOUND, periodLabel, summarize } from "@/lib/period";
import { useData } from "@/lib/store";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/_authenticated/")({
  // The chosen days, "YYYY-MM-DD"; none means today.
  validateSearch: (search): { from?: string; to?: string } => {
    const from = search["from"];
    const to = search["to"];
    return { ...(typeof from === "string" ? { from } : {}), ...(typeof to === "string" ? { to } : {}) };
  },
  beforeLoad: ({ context }) => guard(context.me, "home"),
  head: () =>
    pageHead("Bosh sahifa", "Kunlik savdo, kassa tushumi, umumiy qarzdorlik va faol agentlar statistikasi."),
  component: Index,
});

function Stat({
  icon,
  label,
  value,
  hint,
  brand,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
  brand?: boolean;
}) {
  return (
    <div
      className={
        brand
          ? "rounded-2xl bg-brand p-4 text-primary-foreground shadow-card"
          : "rounded-2xl border bg-card p-4 shadow-card"
      }
    >
      <div className="flex items-center gap-2 text-xs font-medium opacity-80">
        {icon}
        <span className="min-w-0 truncate">{label}</span>
      </div>
      <div className="mt-2 truncate text-[1.35rem] leading-tight font-extrabold tracking-tight tabular">{value}</div>
      <div className="mt-0.5 truncate text-xs opacity-70">{hint}</div>
    </div>
  );
}

function Index() {
  const { data, ready } = useData();
  const me = useMe();
  const mayCash = canUse(me, "accounting");
  const mayDebt = canUse(me, "debts");
  const now = new Date();

  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const period = normalizePeriod(search.from, search.to, now);
  const isToday = period.from === dayOf(now) && period.to === period.from;
  const periodOrders = ready ? data.orders.filter((o) => inPeriod(o.date, period)) : [];
  const sum = summarize(ready ? data.orders : [], ready ? data.cash : [], data.products, period);
  const credit = creditSales(periodOrders, period);
  const debt = totalDebt(data);
  const debtors = data.clients.filter((c) => c.debt > 0).length;
  const active = data.agents.filter((a) => a.active).length;

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    const key = dayKey(d);
    const total = data.orders
      .filter((o) => dayKey(new Date(o.date)) === key)
      .reduce((s, o) => s + o.total, 0);
    return { key, label: KUN_QISQA[d.getDay()] ?? "", total };
  });
  const max = Math.max(1, ...week.map((w) => w.total));
  const low = data.products.filter((p) => p.stock <= 20);
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "—";

  return (
    <div>
      <PageTitle title="Bosh sahifa" subtitle={ready ? (isToday ? longDate(now) : periodLabel(period)) : "\u00a0"} />

      {ready ? (
        <PeriodFilter
          period={period}
          today={now}
          onChange={(p) => void navigate({ to: ".", search: p.from === dayOf(now) && p.to === p.from ? {} : p, replace: true })}
        />
      ) : null}

      {me.role === "rahbar" ? <AddShopButton className="mb-4 w-full" /> : null}

      <div className="grid grid-cols-2 gap-3">
        <Stat
          brand
          icon={<ShoppingCart className="size-4 shrink-0" />}
          label={isToday ? "Kunlik savdo" : "Savdo"}
          value={money(sum.sales)}
          hint={`so'm · ${sum.orders} ta buyurtma`}
        />
        {mayCash ? <Stat
          icon={<Wallet className="size-4 shrink-0 text-success" />}
          label="Kassa tushumi"
          value={money(sum.income)}
          hint={isToday ? "so'm · bugun" : "so'm · tanlangan davr"}
        /> : null}
        {mayDebt ? <Stat
          icon={<HandCoins className="size-4 shrink-0 text-destructive" />}
          label="Nasiyaga sotildi"
          value={money(credit)}
          hint={`jami qarz: ${shortMoney(debt)} · ${debtors} ta do'kon`}
        /> : null}
        <Stat
          icon={<Users className="size-4 shrink-0 text-primary" />}
          label="Faol agentlar"
          value={`${active} / ${data.agents.length}`}
          hint="hozir yo'nalishda"
        />
      </div>

      {mayCash ? <section className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Hisoblar qoldig'i</h2>
          <Link to="/kassa" className="flex items-center text-sm font-medium text-primary">
            Kassa <ChevronRight className="size-4" />
          </Link>
        </div>
        <Balances balances={data.balances} />
      </section> : null}

      <Card className="mt-4">
        <h2 className="font-bold">Oxirgi 7 kun savdosi</h2>
        <div className="mt-4 flex h-36 items-end gap-2">
          {week.map((w, i) => (
            <div key={w.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="max-w-full truncate text-[10px] font-medium text-muted-foreground tabular">
                {w.total > 0 ? shortMoney(w.total) : ""}
              </span>
              <div
                className={`w-full rounded-t-lg ${i === 6 ? "bg-primary" : "bg-secondary"}`}
                style={{ height: `${Math.max(3, (w.total / max) * 100)}%` }}
              />
              <span className={`text-xs ${i === 6 ? "font-bold text-primary" : "text-muted-foreground"}`}>
                {w.label}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">{isToday ? "Bugungi buyurtmalar" : "Buyurtmalar"}</h2>
          {canUse(me, "orders") ? <Link to="/buyurtmalar" className="flex items-center text-sm font-medium text-primary">
            Barchasi <ChevronRight className="size-4" />
          </Link> : null}
        </div>
        {!ready ? null : periodOrders.length === 0 ? (
          <Empty>{NOTHING_FOUND}</Empty>
        ) : (
          <Card className="divide-y p-0">
            {periodOrders.map((o) => (
              <div key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{clientName(o.clientId)}</div>
                  <div className="text-xs text-muted-foreground">
                    №{o.number} · {isToday ? `bugun ${fmtTime(o.date)}` : `${fmtDate(o.date)}, ${fmtTime(o.date)}`}
                    {o.total > o.paid ? ` · nasiya ${money(o.total - o.paid)}` : ""}
                  </div>
                </div>
                <div className="text-right font-bold tabular">{som(o.total)}</div>
              </div>
            ))}
          </Card>
        )}
      </section>

      {canUse(me, "stock") && low.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-2 flex items-center gap-2 font-bold">
            <AlertTriangle className="size-4 text-warning" /> Omborda kam qolgan
          </h2>
          <Card className="divide-y p-0">
            {low.map((p) => (
              <div key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                <span className="truncate font-medium">{p.name}</span>
                <Pill tone={p.stock === 0 ? "danger" : "warning"}>
                  {p.stock} {p.unit}
                </Pill>
              </div>
            ))}
          </Card>
        </section>
      ) : null}
    </div>
  );
}
