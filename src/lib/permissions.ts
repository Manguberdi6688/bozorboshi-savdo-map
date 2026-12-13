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
] as const;

export type PermissionKey = (typeof PERMISSION_DEFINITIONS)[number]["key"];
export type AgentPermissions = Record<PermissionKey, boolean>;
/** Roles whose access the director sets with switches. */
export type StaffRole = "agent" | "ekspeditor";
type Definition = { key: PermissionKey; label: string };

const EKSPEDITOR_FIRST: readonly PermissionKey[] = ["delivery", "payments", "routes"];
const EKSPEDITOR_LABEL: Partial<Record<PermissionKey, string>> = { routes: "Xarita / Marshrutlarni ko'rish" };

/** The switches the director sees for a role, in display order. */
export function permissionList(role: StaffRole): readonly Definition[] {
  if (role === "agent") return PERMISSION_DEFINITIONS.filter(({ key }) => key !== "delivery");
  const byKey = new Map<PermissionKey, Definition>(PERMISSION_DEFINITIONS.map((d) => [d.key, d]));
  const ordered = [...EKSPEDITOR_FIRST, ...PERMISSION_DEFINITIONS.map((d) => d.key).filter((k) => !EKSPEDITOR_FIRST.includes(k))];
  return ordered.flatMap((key) => {
    const def = byKey.get(key);
    return def ? [{ key, label: EKSPEDITOR_LABEL[key] ?? def.label }] : [];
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
 * may not use; an Ekspeditor gets delivery, payments and the map, and the director switches on the rest.
 */
export function defaultPermissions(role: StaffRole): AgentPermissions {
  if (role === "agent") return allPermissionsFor("agent");
  return { ...noPermissions(), delivery: true, payments: true, routes: true };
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
