import { describe, expect, it } from "vitest";
import { agentCredentialsSchema, agentEmail, normalizeLogin, validateAgentDetails } from "@/lib/agent-auth";
import { allPermissions } from "@/lib/permissions";

const valid = { role: "agent" as const, name: "Aziz Karimov", login: "+998901112233", password: "Xavfsiz123", region: "Qarshi", permissions: allPermissions() };

describe("agent hisoblari", () => {
  it("requires a complete boolean permission set at the server boundary", () => {
    expect(agentCredentialsSchema.parse(valid).permissions).toEqual(allPermissions());
    expect(agentCredentialsSchema.safeParse({ ...valid, permissions: { orders: "true" } }).success).toBe(false);
    expect(agentCredentialsSchema.safeParse({ ...valid, permissions: null }).success).toBe(false);
  });

  it("login va parol rahbar bergan hisob uchun majburiy", () => {
    expect(validateAgentDetails({ ...valid, login: "  +998901112233  " }, true)).toBeNull();
    expect(normalizeLogin("  Agent01  ")).toBe("agent01");
    expect(validateAgentDetails({ ...valid, login: "ab" }, true)).not.toBeNull();
    expect(validateAgentDetails({ ...valid, password: "1234567" }, true)).not.toBeNull();
  });

  it("tahrirlashda parol bo'sh qolsa, eski parol saqlanadi", () => {
    expect(validateAgentDetails({ ...valid, password: "" }, false)).toBeNull();
    expect(validateAgentDetails({ ...valid, password: "" }, true)).not.toBeNull();
  });

  it("bir xil login har doim bir xil ichki hisob manzilini beradi", async () => {
    expect(await agentEmail(" Agent01 ")).toBe(await agentEmail("agent01"));
    expect(await agentEmail("agent01")).not.toBe(await agentEmail("agent02"));
  });
});
