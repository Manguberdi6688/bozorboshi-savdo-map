import { Link } from "@tanstack/react-router";
import { Home, Inbox, LogOut, MapPin, Package, ShoppingCart, Store, Truck, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { useSignOut } from "@/hooks/use-sign-out";
import { can, type Page } from "@/lib/access";
import type { Me } from "@/lib/types";

const NAV = [
  { page: "home", to: "/", label: "Bosh sahifa", short: "Asosiy", icon: Home },
  { page: "orders", to: "/buyurtmalar", label: "Buyurtmalar", short: "Buyurtma", icon: ShoppingCart },
  { page: "incoming", to: "/kelgan-buyurtmalar", label: "Agentlar buyurtmalari", short: "Kelgan", icon: Inbox },
  { page: "delivery", to: "/yetkazib-berish", label: "Yetkazib berish", short: "Yetkazish", icon: Truck },
  { page: "stock", to: "/ombor", label: "Ombor", short: "Ombor", icon: Package },
  { page: "clients", to: "/mijozlar", label: "Mijozlar va qarzlar", short: "Mijozlar", icon: Store },
  { page: "map", to: "/xarita", label: "Agentlar xaritasi", short: "Xarita", icon: MapPin },
  { page: "cash", to: "/kassa", label: "Kassa", short: "Kassa", icon: Wallet },
] as const satisfies readonly { page: Page; to: string; label: string; short: string; icon: unknown }[];

export const ROLE_LABEL = { rahbar: "Rahbar", agent: "Agent", ekspeditor: "Ekspeditor", operator: "Operator" } as const;

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" width={32} height={32} className="size-8 rounded-lg" />
      <span className="text-lg font-extrabold tracking-tight">SavdoPro</span>
    </span>
  );
}

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const signOut = useSignOut();
  // Only the director and agents see agents on the map; for the others it shows shops only.
  const nav = NAV.filter((n) => can(me, n.page)).map((n) =>
    n.page === "map" && me.role !== "rahbar" && me.role !== "agent" ? { ...n, label: "Xarita" } : n,
  );
  const staff = can(me, "staff");

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Desktop side menu */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-card p-4 md:flex">
        <div className="px-2 py-3">
          <Logo />
        </div>
        <nav aria-label="Asosiy menyu" className="mt-4 flex flex-col gap-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
            >
              <Icon className="size-5" />
              {label}
            </Link>
          ))}
          {staff ? (
            <Link
              to="/xodimlar"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
            >
              <Users className="size-5" />
              Xodimlar va sozlamalar
            </Link>
          ) : null}
        </nav>
        <div className="mt-auto border-t pt-3">
          <div className="px-2">
            <div className="truncate text-sm font-semibold">{me.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {me.role ? ROLE_LABEL[me.role] : ""} · {me.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="size-5" />
            Chiqish
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 grid h-[calc(3.5rem+env(safe-area-inset-top))] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-card/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          {staff ? (
            <Link
              to="/xodimlar"
              aria-label="Xodimlar va sozlamalar"
              className="flex size-10 items-center justify-center rounded-full text-muted-foreground data-[status=active]:bg-secondary data-[status=active]:text-primary"
            >
              <Users className="size-5" />
            </Link>
          ) : null}
          <button
            type="button"
            aria-label="Chiqish"
            onClick={() => void signOut()}
            className="flex size-10 items-center justify-center rounded-full text-muted-foreground"
          >
            <LogOut className="size-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-safe-nav md:px-8 md:pt-8 md:pb-10">
        {children}
      </main>

      {/* Mobile bottom menu */}
      <nav
        aria-label="Asosiy menyu"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        className="fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        {nav.map(({ to, short, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === "/" }}
            className="group flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-1 text-[10.5px] font-medium text-muted-foreground data-[status=active]:text-primary"
          >
            <span className="flex h-7 w-11 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-secondary">
              <Icon className="size-5" />
            </span>
            <span className="max-w-full truncate">{short}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
