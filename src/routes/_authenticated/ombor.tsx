import { createFileRoute } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, FormSheet, NumInput, PageTitle, Pill, SelectInput, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { money, parseNum, som } from "@/lib/format";
import { guard } from "@/lib/access";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/ombor")({
  beforeLoad: ({ context }) => guard(context.me, "stock"),
  head: () => pageHead("Ombor", "Tovarlar ro'yxati, kelish va sotish narxi, qoldiq hamda yangi tovar qo'shish."),
  component: StockPage,
});

function StockPage() {
  const { data } = useData();
  const boss = useMe().role === "rahbar";
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = data.products.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const value = data.products.reduce((s, p) => s + p.costPrice * p.stock, 0);

  return (
    <div>
      <PageTitle
        title="Ombor"
        subtitle={`${data.products.length} xil tovar`}
        {...(boss
          ? {
              action: (
                <Button onClick={() => setOpen(true)} className="h-11 rounded-xl px-4 font-semibold">
                  <Plus /> Yangi tovar
                </Button>
              ),
            }
          : {})}
      />

      {boss ? (
        <div className="mb-4 rounded-2xl bg-brand p-4 text-primary-foreground shadow-card">
          <div className="text-xs font-medium opacity-80">Ombor qiymati (kelish narxida)</div>
          <div className="mt-1 text-2xl font-extrabold tabular">{som(value)}</div>
        </div>
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        <TextInput
          type="search"
          aria-label="Tovar qidirish"
          placeholder="Tovar qidirish..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-11"
        />
      </div>

      <div className="mt-4">
        {list.length === 0 ? (
          <Empty>Tovar topilmadi</Empty>
        ) : (
          <ul className="space-y-3">
            {list.map((p) => (
              <li key={p.id}>
                <Card>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <h2 className="truncate font-bold">{p.name}</h2>
                    <Pill tone={p.stock === 0 ? "danger" : p.stock <= 20 ? "warning" : "success"}>
                      {p.stock === 0 ? "Tugagan" : `${money(p.stock)} ${p.unit}`}
                    </Pill>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    {boss ? (
                      <div>
                        <dt className="text-xs text-muted-foreground">Kelish narxi</dt>
                        <dd className="font-semibold tabular">{som(p.costPrice)}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-xs text-muted-foreground">Sotish narxi</dt>
                      <dd className="font-semibold text-primary tabular">{som(p.salePrice)}</dd>
                    </div>
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormSheet open={open} onOpenChange={setOpen} title="Yangi tovar" description="Tovar ma'lumotlarini kiriting.">
        {open ? <ProductForm onDone={() => setOpen(false)} /> : null}
      </FormSheet>
    </div>
  );
}

function ProductForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("dona");
  const [cost, setCost] = useState("");
  const [sale, setSale] = useState("");
  const [stock, setStock] = useState("");
  const actions = useActions();
  const run = useSubmit();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () =>
            actions.addProduct({
              name,
              unit,
              costPrice: parseNum(cost),
              salePrice: parseNum(sale),
              stock: parseNum(stock),
            }),
          "Tovar qo'shildi",
          onDone,
        );
      }}
    >
      <Field label="Tovar nomi">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan: Fanta 1 L" />
      </Field>
      <Field label="O'lchov birligi">
        <SelectInput value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="dona">dona</option>
          <option value="kg">kg</option>
          <option value="litr">litr</option>
          <option value="quti">quti</option>
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kelish narxi">
          <NumInput value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Sotish narxi">
          <NumInput value={sale} onChange={(e) => setSale(e.target.value)} placeholder="0" />
        </Field>
      </div>
      <Field label="Qoldiq (miqdori)">
        <NumInput value={stock} onChange={(e) => setStock(e.target.value)} placeholder="0" />
      </Field>
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        Tovarni saqlash
      </Button>
    </form>
  );
}
