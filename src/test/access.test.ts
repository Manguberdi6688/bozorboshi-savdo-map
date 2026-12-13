import { describe, expect, it } from "vitest";
import { can, canUse, guard, hasAnyPage, homePath, type Page } from "@/lib/access";
import { allPermissions, defaultPermissions, noPermissions, normalizePermissions, permissionList, permissionsForRole } from "@/lib/permissions";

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
  for (const { key } of permissionList("agent")) {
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

describe("ekspeditor dostuplari", () => {
  const eks = (permissions = defaultPermissions("ekspeditor")) => ({ role: "ekspeditor" as const, permissions });
  const pages: Page[] = [...ALL, "delivery"];

  it("yangi ekspeditorda faqat yetkazib berish, to'lov va xarita yoqilgan", () => {
    const on = permissionList("ekspeditor").filter(({ key }) => defaultPermissions("ekspeditor")[key]).map(({ key }) => key);
    expect(on).toEqual(["delivery", "payments", "routes"]);
    expect(pages.filter((p) => can(eks(), p))).toEqual(["map", "delivery"]);
    expect(homePath(eks())).toBe("/yetkazib-berish");
  });

  it("ekspeditor ro'yxatida agentning barcha dostuplari va yetkazib berish bor", () => {
    expect(permissionList("ekspeditor").map(({ key }) => key).sort()).toEqual(
      [...permissionList("agent").map(({ key }) => key), "delivery"].sort(),
    );
  });

  it("o'chirilgan dostup ekspeditordan tugma va bo'limni yashiradi", () => {
    const noDelivery = eks({ ...defaultPermissions("ekspeditor"), delivery: false });
    expect(canUse(noDelivery, "delivery")).toBe(false);
    expect(can(noDelivery, "delivery")).toBe(true); // to'lov uchun ochiq qoladi
    const noPay = eks({ ...defaultPermissions("ekspeditor"), payments: false });
    expect(canUse(noPay, "payments")).toBe(false);
    const neither = eks({ ...defaultPermissions("ekspeditor"), delivery: false, payments: false });
    expect(can(neither, "delivery")).toBe(false);
    expect(homePath(neither)).toBe("/xarita");
    expect(can(eks({ ...defaultPermissions("ekspeditor"), routes: false }), "map")).toBe(false);
  });

  it("rahbar yoqqan qo'shimcha dostup ekspeditorga bo'limni ochadi", () => {
    for (const [key, page] of [["orders", "orders"], ["stock", "stock"], ["accounting", "cash"], ["reports", "home"], ["debts", "clients"]] as const) {
      expect(can(eks(), page)).toBe(false);
      expect(can(eks({ ...defaultPermissions("ekspeditor"), [key]: true }), page)).toBe(true);
    }
  });

  it("hamma dostupi o'chirilgan ekspeditor hech narsani ko'rmaydi", () => {
    expect(hasAnyPage(eks(noPermissions()))).toBe(false);
  });

  it("agent hech qachon yetkazib berish huquqini olmaydi", () => {
    expect(canUse(agent, "delivery")).toBe(false);
    expect(can(agent, "delivery")).toBe(false);
    expect(permissionsForRole("agent", allPermissions()).delivery).toBe(false);
    expect(permissionsForRole("ekspeditor", allPermissions()).delivery).toBe(true);
  });
});

describe("operator dostuplari", () => {
  const op = (permissions = defaultPermissions("operator")) => ({ role: "operator" as const, permissions });
  const pages: Page[] = [...ALL, "delivery", "incoming"];

  it("yangi operatorda faqat buyurtmalarni tasdiqlash, ombor va yetkazib berishga chiqarish yoqilgan", () => {
    const on = permissionList("operator").filter(({ key }) => defaultPermissions("operator")[key]).map(({ key }) => key);
    expect(on).toEqual(["confirm_orders", "stock", "dispatch"]);
    expect(pages.filter((p) => can(op(), p))).toEqual(["stock", "incoming"]);
    expect(homePath(op())).toBe("/kelgan-buyurtmalar");
  });

  it("o'chirilgan dostup operatordan bo'lim va tugmani yashiradi", () => {
    expect(can(op({ ...defaultPermissions("operator"), confirm_orders: false }), "incoming")).toBe(false);
    expect(can(op({ ...defaultPermissions("operator"), stock: false }), "stock")).toBe(false);
    expect(canUse(op({ ...defaultPermissions("operator"), dispatch: false }), "dispatch")).toBe(false);
    expect(hasAnyPage(op(noPermissions()))).toBe(false);
  });

  it("tasdiqlash huquqi faqat operatorda bo'ladi", () => {
    const eks = { role: "ekspeditor" as const, permissions: allPermissions() };
    for (const other of [agent, eks]) {
      expect(canUse(other, "confirm_orders")).toBe(false);
      expect(can(other, "incoming")).toBe(false);
    }
    expect(permissionsForRole("agent", allPermissions()).confirm_orders).toBe(false);
    expect(permissionsForRole("operator", allPermissions()).delivery).toBe(false);
    expect(can(director, "incoming")).toBe(true);
  });
});
