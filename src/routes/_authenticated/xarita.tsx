import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useState } from "react";
import { Card, Empty, PageTitle, Pill } from "@/components/kit";
import { agoText, fmtTime, isSameDay, fmtDateTime } from "@/lib/format";
import { guard } from "@/lib/access";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { useData } from "@/lib/store";

const AgentMap = lazy(() => import("@/components/AgentMap"));

export const Route = createFileRoute("/_authenticated/xarita")({
  beforeLoad: ({ context }) => guard(context.me, "map"),
  head: () => pageHead("Agentlar xaritasi", "Agentlarning oxirgi joylashuvi va tashriflar ro'yxati."),
  component: MapPage,
});

function MapSkeleton() {
  return <div className="h-full w-full animate-pulse bg-muted" />;
}

function MapPage() {
  const { data } = useData();
  // An ekspeditor uses the map for shop locations only; agents and their visits are not theirs to see.
  const role = useMe().role;
  const shopsOnly = role === "ekspeditor" || role === "operator";
  const [selected, setSelected] = useState<string | null>(null);
  const onSelect = useCallback((id: string) => setSelected(id), []);
  const now = new Date();
  const visits = data.visits.filter((v) => !selected || v.agentId === selected);
  const agentName = (id: string) => data.agents.find((a) => a.id === id)?.name ?? "—";
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "—";

  return (
    <div>
      <PageTitle
        title={shopsOnly ? "Xarita" : "Agentlar xaritasi"}
        subtitle={shopsOnly ? `${data.clients.filter((c) => c.lat != null && c.lng != null).length} ta do'kon xaritada` : `${data.agents.filter((a) => a.active).length} ta agent faol`}
      />

      <div className="relative isolate z-0 h-[46dvh] min-h-64 overflow-hidden rounded-2xl border shadow-card md:h-[420px]">
        <ClientOnly fallback={<MapSkeleton />}>
          <Suspense fallback={<MapSkeleton />}>
            <AgentMap agents={data.agents} clients={data.clients} selectedId={selected} onSelect={onSelect} />
          </Suspense>
        </ClientOnly>
      </div>

      {shopsOnly ? null : <>
      <h2 className="mt-5 mb-2 font-bold">Agentlar</h2>
      {data.agents.length === 0 ? <Empty>Hozircha agentlar yo'q. Xodimlar bo'limida agent tayinlang.</Empty> : null}
      <ul className="space-y-2">
        {data.agents.map((a) => {
          const on = a.id === selected;
          return (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setSelected(on ? null : a.id)}
                className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-card transition-colors ${
                  on ? "border-primary ring-3 ring-ring/20" : ""
                }`}
              >
                <span
                  className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    a.active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {a.name
                    .split(" ")
                    .map((w) => w.charAt(0))
                    .join("")
                    .slice(0, 2)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[a.region, a.lastSeen ? agoText(a.lastSeen, now) : "hali tashrif yo'q"].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Pill tone={a.active ? "success" : "muted"}>{a.active ? "Faol" : "Nofaol"}</Pill>
              </button>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-6 mb-2 font-bold">
        Tashriflar{selected ? ` — ${agentName(selected)}` : ""}
      </h2>
      {visits.length === 0 ? (
        <Empty>Tashriflar yo'q</Empty>
      ) : (
        <Card className="divide-y p-0">
          {visits.slice(0, 30).map((v) => (
            <div key={v.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{clientName(v.clientId)}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {agentName(v.agentId)} · {v.result}
                </div>
              </div>
              <span className="text-xs text-muted-foreground tabular">
                {isSameDay(v.time, now) ? fmtTime(v.time) : fmtDateTime(v.time)}
              </span>
            </div>
          ))}
        </Card>
      )}
      </>}
    </div>
  );
}
