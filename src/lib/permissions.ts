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
] as const;

export type PermissionKey = (typeof PERMISSION_DEFINITIONS)[number]["key"];
export type AgentPermissions = Record<PermissionKey, boolean>;

/** New agents start with full access; the director switches off what they may not use. */
export function allPermissions(): AgentPermissions {
  return Object.fromEntries(PERMISSION_DEFINITIONS.map(({ key }) => [key, true])) as AgentPermissions;
}

export function noPermissions(): AgentPermissions {
  return Object.fromEntries(PERMISSION_DEFINITIONS.map(({ key }) => [key, false])) as AgentPermissions;
}

/** Stored JSON is always converted to a complete, boolean-only permission set. */
export function normalizePermissions(value: unknown): AgentPermissions {
  const source = value != null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(
    PERMISSION_DEFINITIONS.map(({ key }) => [key, source[key] === true]),
  ) as AgentPermissions;
}
