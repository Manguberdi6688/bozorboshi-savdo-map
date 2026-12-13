// Browser-only (Leaflet touches window on import): load with React.lazy behind <ClientOnly>.
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { distanceText, durationText, fetchDrivingRoute, type DrivingRoute, type LatLng } from "@/lib/route";
import type { Agent, Client } from "@/lib/types";

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase()
    .replace(/[^\p{L}]/gu, "");
}

function text(tag: string, value: string, className: string) {
  const el = document.createElement(tag);
  el.textContent = value;
  el.className = className;
  return el;
}

// Where the map opens before any GPS pin exists: Xonqa tumani, Xorazm.
const HOME: [number, number] = [41.474, 60.783];
const HOME_ZOOM = 12;
const STORE_COLOR = "#f59e0b";
const AGENT_ON = "var(--primary)";
const AGENT_OFF = "var(--muted-foreground)";
const ROUTE_COLOR = "#2563eb";

type RouteState = { shop: string; status: "locating" | "loading" } | { shop: string; status: "ready"; route: DrivingRoute };

function locate(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Bu qurilmada joylashuvni aniqlab bo'lmaydi"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error("Joylashuv aniqlanmadi. Qurilmada joylashuvga ruxsat bering.")),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

/** The person's own position: a blue dot with a white ring. */
const ME_ICON = L.divIcon({
  className: "",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `<span style="display:block;width:22px;height:22px;border-radius:9999px;background:${ROUTE_COLOR};border:3px solid #fff;box-shadow:0 0 0 2px ${ROUTE_COLOR}55,0 2px 4px rgb(0 0 0 / .35)"></span>`,
});

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** A teardrop pin whose tip sits on the coordinate; `inner` is drawn in the white-on-colour head. */
function pin(color: string, inner: string, selected = false) {
  return L.divIcon({
    className: "",
    iconSize: [36, 46],
    iconAnchor: [18, 45],
    popupAnchor: [0, -40],
    html: `<svg width="36" height="46" viewBox="0 0 36 46" style="overflow:visible;filter:drop-shadow(0 2px 3px rgb(0 0 0 / .35))">
      <path d="M18 1C8.6 1 1 8.5 1 17.8c0 12 14.2 25.4 17 27.2 2.8-1.8 17-15.2 17-27.2C35 8.5 27.4 1 18 1z" fill="${color}" stroke="#fff" stroke-width="${selected ? 4 : 2}"/>
      ${inner}
    </svg>`,
  });
}

const STORE_GLYPH =
  '<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 16.5 12 11h12l1.5 5.5"/><path d="M10.5 16.5h15"/><path d="M12 16.5V25h12v-8.5"/><path d="M16 25v-4.5h4V25"/></g>';

const agentGlyph = (name: string) =>
  `<text x="18" y="22.5" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" font-family="inherit">${escapeHtml(initials(name))}</text>`;

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-3 shrink-0 rounded-full border border-card" style={{ background: color }} />
      {label}
    </span>
  );
}

export default function AgentMap({
  agents,
  clients,
  selectedId,
  onSelect,
}: {
  agents: Agent[];
  clients: Client[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  // Each request gets a number; an answer for an older or cleared request is dropped.
  const routeRun = useRef(0);
  const [route, setRoute] = useState<RouteState | null>(null);

  const clearRoute = useCallback(() => {
    routeRun.current += 1;
    routeLayer.current?.clearLayers();
    setRoute(null);
  }, []);

  const showRoute = useCallback(async (shop: { name: string; lat: number; lng: number }) => {
    const run = (routeRun.current += 1);
    const stale = () => run !== routeRun.current;
    routeLayer.current?.clearLayers();
    map.current?.closePopup();
    setRoute({ shop: shop.name, status: "locating" });
    try {
      const me = await locate();
      if (stale()) return;
      setRoute({ shop: shop.name, status: "loading" });
      const found = await fetchDrivingRoute(me, shop).catch(() => null);
      if (stale()) return;
      if (!found) throw new Error("Yo'lni hisoblab bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.");
      const g = routeLayer.current;
      const m = map.current;
      if (!g || !m) return;
      const line = L.polyline(found.path, { color: ROUTE_COLOR, weight: 7, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(g);
      L.marker([me.lat, me.lng], { icon: ME_ICON, title: "Sizning joylashuvingiz", zIndexOffset: 3000 })
        .bindPopup("Sizning joylashuvingiz")
        .addTo(g);
      m.invalidateSize();
      m.fitBounds(line.getBounds().extend([me.lat, me.lng]).extend([shop.lat, shop.lng]), { paddingTopLeft: [40, 104], paddingBottomRight: [40, 40] });
      setRoute({ shop: shop.name, status: "ready", route: found });
    } catch (e) {
      if (stale()) return;
      setRoute(null);
      toast.error(e instanceof Error ? e.message : "Yo'lni hisoblab bo'lmadi");
    }
  }, []);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(HOME, HOME_ZOOM);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    routeLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      routeRun.current += 1;
      // A remounted map starts at the default view again, so it must frame the pins again.
      fitted.current = false;
      m.remove();
      map.current = null;
      layer.current = null;
      routeLayer.current = null;
    };
  }, []);

  useEffect(() => {
    const g = layer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();

    for (const c of clients) {
      if (c.lat == null || c.lng == null) continue;
      const pop = document.createElement("div");
      const shop = { name: c.name, lat: c.lat, lng: c.lng };
      const go = text("button", "Yo'l ko'rsatish", "mt-2 flex h-10 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground");
      go.setAttribute("type", "button");
      go.addEventListener("click", () => void showRoute(shop));
      pop.append(text("strong", c.name, "block"), text("span", [c.region, c.address].filter(Boolean).join(" · "), "block text-xs"), go);
      L.marker([c.lat, c.lng], { icon: pin(STORE_COLOR, STORE_GLYPH), title: c.name })
        .bindPopup(pop, { minWidth: 180 })
        .addTo(g);
    }

    const placed = agents.flatMap((a) => (a.lat != null && a.lng != null ? [{ ...a, lat: a.lat, lng: a.lng }] : []));
    for (const a of placed) {
      const sel = a.id === selectedId;
      const icon = pin(a.active ? AGENT_ON : AGENT_OFF, agentGlyph(a.name), sel);
      const pop = document.createElement("div");
      pop.append(text("strong", a.name, "block"), text("span", a.region, "block text-xs"));
      L.marker([a.lat, a.lng], { icon, title: a.name, zIndexOffset: sel ? 2000 : 1000 })
        .bindPopup(pop)
        .on("click", () => onSelect(a.id))
        .addTo(g);
    }

    // Frame the active agents and the shops; if only inactive agents have a position, frame those.
    const shops = clients.flatMap((c) => (c.lat != null && c.lng != null ? [[c.lat, c.lng] as [number, number]] : []));
    const at = (list: typeof placed) => list.map((a) => [a.lat, a.lng] as [number, number]);
    const live = [...at(placed.filter((a) => a.active)), ...shops];
    const points = live.length > 0 ? live : at(placed);
    // Once, when the first pins arrive: later check-ins must not pull the map away from where the person is looking.
    if (!fitted.current && points.length > 0) {
      fitted.current = true;
      m.invalidateSize();
      m.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 15 });
    }
  }, [agents, clients, selectedId, onSelect, showRoute]);

  useEffect(() => {
    const a = agents.find((x) => x.id === selectedId);
    if (a?.lat != null && a.lng != null && map.current) map.current.flyTo([a.lat, a.lng], 14, { duration: 0.6 });
  }, [selectedId, agents]);

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" role="application" aria-label="Agentlar xaritasi" />
      {route ? (
        <div
          role="status"
          className="absolute top-2 right-2 left-14 z-[500] grid max-w-md grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border bg-card/95 py-2 pr-2 pl-3 shadow-card backdrop-blur-md sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3"
        >
          <span className="hidden size-9 shrink-0 items-center justify-center rounded-full text-white sm:flex" style={{ background: ROUTE_COLOR }}>
            <Navigation className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs text-muted-foreground">{route.shop}</div>
            {route.status === "ready" ? (
              <div className="flex flex-wrap gap-x-3 text-sm font-bold tabular">
                <span>{distanceText(route.route.km)}</span>
                <span>{durationText(route.route.minutes)}</span>
              </div>
            ) : (
              <div className="truncate text-sm font-semibold">
                {route.status === "locating" ? "Joylashuvingiz aniqlanmoqda…" : "Yo'l hisoblanmoqda…"}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={clearRoute}
            className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-secondary px-3 text-sm font-semibold"
          >
            <X className="size-4" /> Yopish
          </button>
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-6 left-2 z-[500] flex flex-col gap-1 rounded-xl border bg-card/95 px-2.5 py-2 text-xs font-medium shadow-card">
        <LegendDot color={AGENT_ON} label="Faol agent" />
        <LegendDot color={AGENT_OFF} label="Nofaol agent" />
        <LegendDot color={STORE_COLOR} label="Do'kon" />
      </div>
    </div>
  );
}
