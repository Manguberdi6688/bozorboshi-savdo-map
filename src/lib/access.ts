// Which role and permission set may open each page. The database enforces the same split.
import { redirect } from "@tanstack/react-router";
import type { PermissionKey } from "./permissions";
import type { Me } from "./types";

export type Page = "home" | "orders" | "stock" | "clients" | "map" | "cash" | "staff" | "delivery";
type Identity = Pick<Me, "role" | "permissions">;

const PAGE_PERMISSION: Partial<Record<Page, PermissionKey>> = {
  home: "reports",
  orders: "orders",
  stock: "stock",
  map: "routes",
  cash: "accounting",
};

/** Directors always have full access; agents only have the switches their director enabled. */
export function canUse(me: Identity, permission: PermissionKey): boolean {
  return me.role === "rahbar" || (me.role === "agent" && me.permissions[permission]);
}

export function can(me: Identity, page: Page): boolean {
  if (me.role === "rahbar") return true;
  if (me.role === "ekspeditor") return page === "delivery";
  if (me.role !== "agent") return false;
  if (page === "staff") return false;
  if (page === "clients") {
    return canUse(me, "debts") || canUse(me, "add_shop") || canUse(me, "routes") || canUse(me, "payments");
  }
  const permission = PAGE_PERMISSION[page];
  return permission != null && canUse(me, permission);
}

/** Returns (vozvrat) are a Rahbar-only action; the database refuses everyone else. */
export function canReturn(role: Me["role"]): boolean {
  return role === "rahbar";
}

export function hasAnyPage(me: Identity): boolean {
  return me.role === "rahbar" || (["orders", "clients", "stock", "map", "home", "cash", "delivery"] as const).some((p) => can(me, p));
}

export function homePath(me: Identity): "/" | "/buyurtmalar" | "/mijozlar" | "/ombor" | "/xarita" | "/kassa" | "/yetkazib-berish" {
  if (me.role === "ekspeditor") return "/yetkazib-berish";
  if (me.role === "rahbar" || can(me, "home")) return me.role === "rahbar" ? "/" : can(me, "orders") ? "/buyurtmalar" : "/";
  if (can(me, "orders")) return "/buyurtmalar";
  if (can(me, "clients")) return "/mijozlar";
  if (can(me, "stock")) return "/ombor";
  if (can(me, "map")) return "/xarita";
  if (can(me, "cash")) return "/kassa";
  return "/";
}

/** Route guard for beforeLoad. People without a role stay put: the layout shows them the waiting screen. */
export function guard(me: Identity, page: Page) {
  if (me.role == null || can(me, page)) return;
  // With every page switched off, / renders the layout's no-access message instead of redirect-looping.
  if (page === "home" && !hasAnyPage(me)) return;
  throw redirect({ to: homePath(me) });
}
