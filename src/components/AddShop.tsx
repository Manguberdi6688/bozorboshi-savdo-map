// "Do'kon qo'shish": one button, three fields in a fixed order (Hudud → Do'kon → Do'kon nomi), GPS and save.
import { MapPin, Store } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormSheet, SelectInput, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { canUse } from "@/lib/access";
import { shopRegions } from "@/lib/logic";
import { useMe } from "@/lib/me";
import { useActions, useData, useSubmit } from "@/lib/store";

const NEW = "__new__";
type Pos = { lat: number; lng: number };

export function AddShopButton({ className = "" }: { className?: string }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  if (!canUse(me, "add_shop")) return null;
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className={`h-12 rounded-xl px-4 text-base font-semibold ${className}`}
      >
        <Store /> Do'kon qo'shish
      </Button>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Do'kon qo'shish"
        description="Hududni, so'ng do'konni tanlang va joylashuvni saqlang."
      >
        {open ? <AddShopForm onDone={() => setOpen(false)} /> : null}
      </FormSheet>
    </>
  );
}

function AddShopForm({ onDone }: { onDone: () => void }) {
  const { data } = useData();
  const me = useMe();
  const actions = useActions();
  const run = useSubmit();
  const [regionPick, setRegionPick] = useState("");
  const [newRegion, setNewRegion] = useState("");
  const [shopPick, setShopPick] = useState("");
  const [name, setName] = useState("");
  const [pos, setPos] = useState<Pos | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const regions = shopRegions(data);
  const region = (regionPick === NEW ? newRegion : regionPick).trim();
  const shops = data.clients.filter((c) => c.region.trim().toLowerCase() === region.toLowerCase());

  function pickRegion(v: string) {
    setRegionPick(v);
    setShopPick("");
    setName("");
  }

  function pickShop(v: string) {
    setShopPick(v);
    setName(v === NEW ? "" : (data.clients.find((c) => c.id === v)?.name ?? ""));
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      toast.error("Bu qurilmada joylashuvni aniqlab bo'lmaydi");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocating(false);
        toast.success("Joylashuv saqlandi");
      },
      () => {
        setLocating(false);
        toast.error("Joylashuv aniqlanmadi. Qurilmada joylashuvga ruxsat bering.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (region && !shopPick) {
          toast.error("Do'konni tanlang");
          return;
        }
        if (saving || locating) return;
        setSaving(true);
        void run(
          () =>
            actions.registerShop({
              region,
              clientId: shopPick === NEW || !shopPick ? null : shopPick,
              name: name.trim(),
              pos,
              agentId: me.role === "agent" ? me.id : null,
            }),
          "Do'kon saqlandi",
          onDone,
        ).finally(() => setSaving(false));
      }}
    >
      <fieldset disabled={saving} className="space-y-4" aria-busy={saving}>
        <div>
          <Field label="1. Hudud">
            <SelectInput
              aria-label="1. Hudud"
              value={regionPick}
              onChange={(e) => pickRegion(e.target.value)}
              required
            >
              <option value="">Hududni tanlang</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value={NEW}>+ Yangi hudud</option>
            </SelectInput>
          </Field>
          {regionPick === NEW ? (
            <TextInput
              aria-label="Yangi hudud nomi"
              className="mt-2"
              value={newRegion}
              maxLength={80}
              required
              onChange={(e) => {
                setNewRegion(e.target.value);
                setShopPick("");
                setName("");
              }}
              placeholder="Yangi hudud nomi"
              autoFocus
            />
          ) : null}
        </div>

        <Field label="2. Do'kon">
          <SelectInput
            aria-label="2. Do'kon"
            value={shopPick}
            disabled={!region}
            onChange={(e) => pickShop(e.target.value)}
            className="disabled:opacity-50"
            required
          >
            <option value="">{region ? "Do'konni tanlang" : "Avval hududni tanlang"}</option>
            {shops.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={NEW}>+ Yangi do'kon</option>
          </SelectInput>
        </Field>

        <Field label="3. Do'kon nomi">
          <TextInput
            aria-label="3. Do'kon nomi"
            value={name}
            maxLength={120}
            required
            disabled={!shopPick}
            onChange={(e) => setName(e.target.value)}
            placeholder={shopPick ? "Do'konning aniq nomi" : "Avval do'konni tanlang"}
            className="disabled:opacity-50"
          />
        </Field>

        <div>
          <Button
            type="button"
            variant="outline"
            disabled={locating}
            onClick={locate}
            className="h-12 w-full rounded-xl bg-card text-base font-semibold"
          >
            <MapPin /> {locating ? "Aniqlanmoqda…" : "Joylashuvni saqlash"}
          </Button>
          <p className="mt-1.5 text-center text-xs text-muted-foreground" role="status">
            {pos
              ? `Joylashuv olindi: ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`
              : "Joylashuv hali olinmagan"}
          </p>
        </div>

        <Button
          type="submit"
          disabled={saving || locating || !region || !shopPick || !name.trim()}
          className="h-12 w-full rounded-xl text-base font-semibold"
        >
          {saving ? "Saqlanmoqda…" : "Saqlash"}
        </Button>
      </fieldset>
    </form>
  );
}
