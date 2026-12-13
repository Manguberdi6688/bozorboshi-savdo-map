import { createFileRoute } from "@tanstack/react-router";
import { MapPin, Phone, Plus, User } from "lucide-react";
import { useState } from "react";
import { AddShopButton } from "@/components/AddShop";
import { Card, Empty, Field, FormSheet, PageTitle, Pill, TextInput } from "@/components/kit";
import { PaymentFields } from "@/components/money";
import { ReceiptDone, useReceiptStaff } from "@/components/Receipt";
import { Button } from "@/components/ui/button";
import { NO_PAY, toPayments } from "@/lib/accounts";
import { fmtTime, isSameDay, som } from "@/lib/format";
import { canUse, guard } from "@/lib/access";
import { pageHead } from "@/lib/head";
import { paymentTotal, totalDebt } from "@/lib/logic";
import { paymentReceipt } from "@/lib/receipt";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";
import type { Client } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/mijozlar")({
  beforeLoad: ({ context }) => guard(context.me, "clients"),
  head: () =>
    pageHead("Mijozlar va qarzlar", "Do'konlar ro'yxati, manzili, joriy qarzdorlik va to'lov qabul qilish."),
  component: ClientsPage,
});

function ClientsPage() {
  const { data, ready } = useData();
  const me = useMe();
  const agent = me.role === "agent";
  const staffer = me.role !== "rahbar";
  const mayDebt = canUse(me, "debts");
  const mayPay = canUse(me, "payments");
  const mayRoute = canUse(me, "routes");
  const now = new Date();
  // An agent's route: the shops they marked or took orders from today.
  const route = agent && ready ? data.visits.filter((v) => v.agentId === me.id && isSameDay(v.time, now)) : [];
  const [adding, setAdding] = useState(false);
  const [payFor, setPayFor] = useState<string | null>(null);
  const payClient = data.clients.find((c) => c.id === payFor);
  const sorted = [...data.clients].sort((a, b) => mayDebt ? b.debt - a.debt : a.name.localeCompare(b.name));

  return (
    <div>
      <PageTitle
        title="Mijozlar"
        subtitle={`${data.clients.length} ta do'kon`}
        action={
          staffer ? null : (
            <Button onClick={() => setAdding(true)} className="h-11 rounded-xl px-4 font-semibold">
              <Plus /> Do'kon
            </Button>
          )
        }
      />

      <AddShopButton className="mb-4 w-full" />

      {mayDebt ? <div className="rounded-2xl bg-brand p-4 text-primary-foreground shadow-card">
        <div className="text-xs font-medium opacity-80">Umumiy qarzdorlik</div>
        <div className="mt-1 text-2xl font-extrabold tabular">{som(totalDebt(data))}</div>
      </div> : null}

      {agent && mayRoute ? (
        <section className="mt-4">
          <h2 className="mb-2 font-bold">Bugungi yo'nalishim</h2>
          {route.length === 0 ? (
            <Empty>Bugun hali do'kon belgilanmagan</Empty>
          ) : (
            <Card className="divide-y p-0">
              {route.map((v) => (
                <div key={v.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{data.clients.find((c) => c.id === v.clientId)?.name ?? "—"}</div>
                    <div className="truncate text-xs text-muted-foreground">{v.result}</div>
                  </div>
                  <span className="text-xs text-muted-foreground tabular">{fmtTime(v.time)}</span>
                </div>
              ))}
            </Card>
          )}
        </section>
      ) : null}

      <div className="mt-4">
        {staffer ? <h2 className="mb-2 font-bold">Do'konlar</h2> : null}
        {sorted.length === 0 ? (
          <Empty>Hozircha do'konlar yo'q</Empty>
        ) : (
          <ul className="space-y-3">
            {sorted.map((c) => (
              <li key={c.id}>
                <Card>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <h2 className="truncate text-lg font-bold">{c.name}</h2>
                    {c.region ? <Pill tone="muted">{c.region}</Pill> : null}
                  </div>
                  <div className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                    {c.owner ? (
                      <div className="flex items-center gap-2">
                        <User className="size-4 shrink-0" /> <span className="min-w-0 truncate">{c.owner}</span>
                      </div>
                    ) : null}
                    {c.address ? (
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0">{c.address}</span>
                      </div>
                    ) : null}
                    {c.phone ? (
                      <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 text-primary">
                        <Phone className="size-4 shrink-0" /> {c.phone}
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t pt-3">
                    {mayDebt ? <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">Joriy qarz</div>
                      <div className={`truncate font-extrabold tabular ${c.debt > 0 ? "text-destructive" : "text-success"}`}>
                        {c.debt > 0 ? som(c.debt) : "Qarzi yo'q"}
                      </div>
                    </div> : <span />}
                    {mayPay && c.debt > 0 ? (
                      <Button onClick={() => setPayFor(c.id)} className="h-11 rounded-xl px-4 font-semibold">
                        To'lov qabul qilish
                      </Button>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormSheet
        open={payClient != null}
        onOpenChange={(o) => !o && setPayFor(null)}
        title="Qarzni so'ndirish"
        description={payClient ? `${payClient.name} — joriy qarz: ${som(payClient.debt)}` : ""}
      >
        {payClient ? <PayForm key={payClient.id} client={payClient} onDone={() => setPayFor(null)} /> : null}
      </FormSheet>

      <FormSheet open={adding} onOpenChange={setAdding} title="Yangi do'kon" description="Do'kon ma'lumotlarini kiriting.">
        {adding ? <ClientForm onDone={() => setAdding(false)} /> : null}
      </FormSheet>
    </div>
  );
}

function PayForm({ client, onDone }: { client: Client; onDone: () => void }) {
  const [pay, setPay] = useState(NO_PAY);
  const actions = useActions();
  const run = useSubmit();
  const receiptStaff = useReceiptStaff();
  const [receipt, setReceipt] = useState<string | null>(null);
  if (receipt) return <ReceiptDone title="To'lov qabul qilindi" text={receipt} onClose={onDone} />;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const payments = toPayments(pay);
        void run(
          () => actions.payDebt(client.id, payments),
          "To'lov qabul qilindi",
          () =>
            setReceipt(
              paymentReceipt({
                client,
                date: new Date().toISOString(),
                payments,
                remaining: client.debt - paymentTotal(payments),
                staff: receiptStaff(),
              }),
            ),
        );
      }}
    >
      <PaymentFields value={pay} onChange={setPay} due={client.debt} restLabel="Qolgan qarz (nasiya)" />
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        To'lovni saqlash
      </Button>
    </form>
  );
}

function ClientForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [owner, setOwner] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const actions = useActions();
  const run = useSubmit();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () => actions.addClient({ name, region: "", owner: owner.trim(), address: address.trim(), phone: phone.trim() }),
          "Do'kon qo'shildi",
          onDone,
        );
      }}
    >
      <Field label="Do'kon nomi">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Egasi">
        <TextInput value={owner} onChange={(e) => setOwner(e.target.value)} />
      </Field>
      <Field label="Manzil">
        <TextInput value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field label="Telefon">
        <TextInput type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998" />
      </Field>
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        Do'konni saqlash
      </Button>
    </form>
  );
}
