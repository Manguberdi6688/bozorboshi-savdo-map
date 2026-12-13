export const PERMISSION_DEFINITIONS = [
  { key: "orders", label: "Buyurtma olish" },
  { key: "add_shop", label: "Yangi do'kon qo'shish" },
  { key: "routes", label: "Marshrutlarni ko'rish va Check-in qilish" },
  { key: "stock", label: "Ombor qoldiqlarini ko'rish" },
  { key: "debts", label: "Mijozlar qarzlarini ko'rish" },
  { key: "payments", label: "To'lov qabul qilish" },
  { key: "price_edit", label: "Narxlarni o'zgartirish / Chegirma berish" },
  { key: "reports", label: "Hisobotlar va statistikani ko'rish" },
  { key: "accounting", label: "Buxgalteriya bo'limiga kirish" },
  // Marking an order delivered is delivery staff work: only an Ekspeditor can hold it.
  { key: "delivery", label: "Yetkazib berish (Topshirildi)" },
  // Confirming agents' orders and releasing them to delivery is Operator work.
  { key: "confirm_orders", label: "Barcha agentlar buyurtmalarini ko'rish va tasdiqlash" },
  { key: "dispatch", label: "Yetkazib berishga chiqarish" },
] as const;

export type PermissionKey = (typeof PERMISSION_DEFINITIONS)[number]["key"];
export type AgentPermissions = Record<PermissionKey, boolean>;
/** Roles whose access the director sets with switches. */
export type StaffRole = "agent" | "ekspeditor" | "operator";
export const STAFF_ROLES = ["agent", "ekspeditor", "operator"] as const satisfies readonly StaffRole[];
type Definition = { key: PermissionKey; label: string };

/** Switches that only one role can hold; everyone else has them forced off. */
export const ROLE_ONLY: Partial<Record<PermissionKey, StaffRole>> = {
  delivery: "ekspeditor",
  confirm_orders: "operator",
  dispatch: "operator",
};
/** What a new account of each role starts with, shown first in its list. Agents start with everything. */
const STARTS_WITH: Record<Exclude<StaffRole, "agent">, readonly PermissionKey[]> = {
  ekspeditor: ["delivery", "payments", "routes"],
  operator: ["confirm_orders", "stock", "dispatch"],
};
const NON_AGENT_LABEL: Partial<Record<PermissionKey, string>> = { routes: "Xarita / Marshrutlarni ko'rish" };

/** The switches the director sees for a role, in display order. */
export function permissionList(role: StaffRole): readonly Definition[] {
  const own = PERMISSION_DEFINITIONS.filter(({ key }) => ROLE_ONLY[key] == null || ROLE_ONLY[key] === role);
  if (role === "agent") return own;
  const first = STARTS_WITH[role];
  const byKey = new Map<PermissionKey, Definition>(own.map((d) => [d.key, d]));
  const ordered = [...first, ...own.map((d) => d.key).filter((k) => !first.includes(k))];
  return ordered.flatMap((key) => {
    const def = byKey.get(key);
    return def ? [{ key, label: NON_AGENT_LABEL[key] ?? def.label }] : [];
  });
}

export function allPermissions(): AgentPermissions {
  return Object.fromEntries(PERMISSION_DEFINITIONS.map(({ key }) => [key, true])) as AgentPermissions;
}

export function noPermissions(): AgentPermissions {
  return Object.fromEntries(PERMISSION_DEFINITIONS.map(({ key }) => [key, false])) as AgentPermissions;
}

/** Every switch of a role turned on ("Barchasini belgilash"). */
export function allPermissionsFor(role: StaffRole): AgentPermissions {
  return { ...noPermissions(), ...Object.fromEntries(permissionList(role).map(({ key }) => [key, true])) };
}

/**
 * What a new account starts with. Agents get everything and the director switches off what they
 * may not use; an Ekspeditor gets delivery, payments and the map, an Operator gets order confirmation,
 * stock and dispatch, and the director switches on the rest.
 */
export function defaultPermissions(role: StaffRole): AgentPermissions {
  if (role === "agent") return allPermissionsFor("agent");
  return { ...noPermissions(), ...Object.fromEntries(STARTS_WITH[role].map((key) => [key, true])) };
}

/** Stored JSON is always converted to a complete, boolean-only permission set. */
export function normalizePermissions(value: unknown): AgentPermissions {
  const source = value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    PERMISSION_DEFINITIONS.map(({ key }) => [key, source[key] === true]),
  ) as AgentPermissions;
}

/** Normalized, and anything the role has no switch for is forced off. */
export function permissionsForRole(role: StaffRole, value: unknown): AgentPermissions {
  const clean = normalizePermissions(value);
  const allowed = new Set(permissionList(role).map(({ key }) => key));
  return Object.fromEntries(
    PERMISSION_DEFINITIONS.map(({ key }) => [key, allowed.has(key) && clean[key]]),
  ) as AgentPermissions;
}
