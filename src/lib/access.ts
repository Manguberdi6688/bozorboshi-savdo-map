// Which role and permission set may open each page. The database enforces the same split.
import { redirect } from "@tanstack/react-router";
import { ROLE_ONLY, type PermissionKey } from "./permissions";
import type { Me } from "./types";

export type Page = "home" | "orders" | "stock" | "clients" | "map" | "cash" | "staff" | "delivery" | "incoming";
type Identity = Pick<Me, "role" | "permissions">;

const PAGE_PERMISSION: Partial<Record<Page, PermissionKey>> = {
  home: "reports",
  orders: "orders",
  stock: "stock",
  map: "routes",
  cash: "accounting",
};

/** Directors always have full access; agents and ekspeditors only have the switches their director enabled. */
export function canUse(me: Identity, permission: PermissionKey): boolean {
  if (me.role === "rahbar") return true;
  if (me.role == null) return false;
  // Delivery belongs to the Ekspeditor and order confirmation to the Operator, whatever is stored.
  const only = ROLE_ONLY[permission];
  if (only != null && me.role !== only) return false;
  return me.permissions[permission];
}

export function can(me: Identity, page: Page): boolean {
  if (me.role === "rahbar") return true;
  if (me.role == null || page === "staff") return false;
  // The delivery queue holds both the "Topshirildi" and the payment buttons.
  if (page === "delivery") return me.role === "ekspeditor" && (canUse(me, "delivery") || canUse(me, "payments"));
  // "Kelib tushgan buyurtmalar": every agent's orders, for the Operator who may see them.
  if (page === "incoming") return canUse(me, "confirm_orders");
  if (page === "clients") {
    // Only an agent works from the shop list; for the others payments and routes do not open it.
    if (me.role !== "agent") return canUse(me, "debts") || canUse(me, "add_shop");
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
  return me.role === "rahbar" || (["orders", "clients", "stock", "map", "home", "cash", "delivery", "incoming"] as const).some((p) => can(me, p));
}

export function homePath(me: Identity): "/" | "/buyurtmalar" | "/mijozlar" | "/ombor" | "/xarita" | "/kassa" | "/yetkazib-berish" | "/kelgan-buyurtmalar" {
  if (me.role === "rahbar") return "/";
  if (can(me, "delivery")) return "/yetkazib-berish";
  if (can(me, "incoming")) return "/kelgan-buyurtmalar";
  if (can(me, "orders")) return "/buyurtmalar";
  if (can(me, "home")) return "/";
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
