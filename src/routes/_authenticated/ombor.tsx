import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, FormSheet, NumInput, PageTitle, Pill, SelectInput, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { money, parseNum, som } from "@/lib/format";
import { guard } from "@/lib/access";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";
import type { Product } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/ombor")({
  beforeLoad: ({ context }) => guard(context.me, "stock"),
  head: () => pageHead("Ombor", "Tovarlar ro'yxati, kelish va sotish narxi, qoldiq hamda yangi tovar qo'shish."),
  component: StockPage,
});

function StockPage() {
  const { data } = useData();
  const boss = useMe().role === "rahbar";
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [arriving, setArriving] = useState<Product | null>(null);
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
                  {boss ? (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Button
                        onClick={() => setArriving(p)}
                        aria-label={`${p.name} — prixod`}
                        className="h-11 rounded-xl font-semibold"
                      >
                        <Plus /> Prixod
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setEditing(p)}
                        aria-label={`${p.name} — tahrirlash`}
                        className="h-11 rounded-xl font-semibold"
                      >
                        <Pencil /> Tahrirlash
                      </Button>
                    </div>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormSheet open={open} onOpenChange={setOpen} title="Yangi tovar" description="Tovar ma'lumotlarini kiriting.">
        {open ? <ProductForm onDone={() => setOpen(false)} /> : null}
      </FormSheet>

      <FormSheet
        open={editing != null}
        onOpenChange={(o) => (o ? null : setEditing(null))}
        title="Tovarni tahrirlash"
        description="Nomi, narxi yoki qoldig'ini o'zgartiring."
      >
        {editing ? <ProductForm product={editing} onDone={() => setEditing(null)} /> : null}
      </FormSheet>

      <FormSheet
        open={arriving != null}
        onOpenChange={(o) => (o ? null : setArriving(null))}
        title="Prixod"
        description="Yangi kelgan tovar miqdori ombordagi qoldiqqa qo'shiladi."
      >
        {arriving ? <ArrivalForm product={arriving} onDone={() => setArriving(null)} /> : null}
      </FormSheet>
    </div>
  );
}

function ArrivalForm({ product, onDone }: { product: Product; onDone: () => void }) {
  const [qty, setQty] = useState("");
  const actions = useActions();
  const run = useSubmit();
  const added = parseNum(qty);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => actions.receiveStock(product.id, added), "Prixod saqlandi", onDone);
      }}
    >
      <div className="rounded-xl bg-secondary/60 p-3 text-sm">
        <div className="font-bold">{product.name}</div>
        <div className="mt-1 text-muted-foreground">
          Hozirgi qoldiq: {money(product.stock)} {product.unit}
        </div>
      </div>
      <Field label={`Kelgan miqdor (${product.unit})`}>
        <NumInput value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" autoFocus />
      </Field>
      {added > 0 ? (
        <p className="text-sm font-semibold tabular">
          Yangi qoldiq: {money(product.stock + added)} {product.unit}
        </p>
      ) : null}
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
        Prixodni saqlash
      </Button>
    </form>
  );
}

function ProductForm({ product, onDone }: { product?: Product; onDone: () => void }) {
  const [name, setName] = useState(product?.name ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "dona");
  const [cost, setCost] = useState(product ? String(product.costPrice) : "");
  const [sale, setSale] = useState(product ? String(product.salePrice) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const actions = useActions();
  const run = useSubmit();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const input = { name, unit, costPrice: parseNum(cost), salePrice: parseNum(sale), stock: parseNum(stock) };
        void run(
          () => (product ? actions.updateProduct(product.id, input) : actions.addProduct(input)),
          product ? "Tovar yangilandi" : "Tovar qo'shildi",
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
          {["dona", "kg", "litr", "quti"].includes(unit) ? null : <option value={unit}>{unit}</option>}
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
