import { describe, expect, it } from "vitest";
import { can, canUse, guard, hasAnyPage, homePath, type Page } from "@/lib/access";
import { allPermissions, noPermissions, normalizePermissions, PERMISSION_DEFINITIONS } from "@/lib/permissions";

const ALL: Page[] = ["home", "orders", "stock", "clients", "map", "cash", "staff"];
const director = { role: "rahbar" as const, permissions: noPermissions() };
const agent = { role: "agent" as const, permissions: allPermissions() };
const waiting = { role: null, permissions: noPermissions() };

describe("rollar va dostuplar", () => {
  it("Rahbar hamma sahifani ko'radi", () => {
    expect(ALL.filter((p) => can(director, p))).toEqual(ALL);
  });

  it("barcha dostuplari yoqilgan Agent xodimlar sahifasidan tashqari hammasini ko'radi", () => {
    expect(ALL.filter((p) => can(agent, p))).toEqual(["home", "orders", "stock", "clients", "map", "cash"]);
    expect(homePath(agent)).toBe("/buyurtmalar");
  });

  it("o'chirilgan dostup tegishli sahifani yopadi", () => {
    const limited = { ...agent, permissions: { ...agent.permissions, orders: false } };
    expect(can(limited, "orders")).toBe(false);
    expect(can(limited, "stock")).toBe(true);
  });

  it("tasdiqlanmagan hisob hech narsani ko'rmaydi", () => {
    expect(ALL.filter((p) => can(waiting, p))).toEqual([]);
  });
});


describe("individual permission controls", () => {
  for (const { key } of PERMISSION_DEFINITIONS) {
    it(`${key} is off unless the director enables it`, () => {
      const limited = { ...agent, permissions: noPermissions() };
      expect(canUse(limited, key)).toBe(false);
      expect(canUse({ ...limited, permissions: { ...limited.permissions, [key]: true } }, key)).toBe(true);
      expect(canUse(director, key)).toBe(true);
      expect(canUse(waiting, key)).toBe(false);
    });
  }
  it("all disabled shows no-access without a redirect loop", () => {
    const limited = { ...agent, permissions: noPermissions() };
    expect(hasAnyPage(limited)).toBe(false);
    expect(() => guard(limited, "home")).not.toThrow();
    expect(() => guard(limited, "orders")).toThrow();
  });
  it("only enabled client-related permissions open clients", () => {
    for (const key of ["debts", "payments", "routes", "add_shop"] as const) {
      expect(can({ ...agent, permissions: { ...noPermissions(), [key]: true } }, "clients")).toBe(true);
    }
    expect(can({ ...agent, permissions: noPermissions() }, "clients")).toBe(false);
  });
  it("stored permission values fail closed", () => {
    expect(normalizePermissions({ orders: "true", stock: 1, debts: true })).toEqual({ ...noPermissions(), debts: true });
    expect(normalizePermissions(null)).toEqual(noPermissions());
  });
});
