import { z } from "zod";
import { PERMISSION_DEFINITIONS, STAFF_ROLES, type AgentPermissions } from "./permissions";

export const staffAccountRoleSchema = z.enum(STAFF_ROLES);
export type StaffAccountRole = z.infer<typeof staffAccountRoleSchema>;

export const agentCredentialsSchema = z.object({
  role: staffAccountRoleSchema,
  name: z.string().max(80),
  login: z.string().max(40),
  password: z.string().max(72),
  region: z.string().max(80),
  permissions: z.object(Object.fromEntries(PERMISSION_DEFINITIONS.map(({ key }) => [key, z.boolean()])) as Record<keyof AgentPermissions, z.ZodBoolean>),
});

export type AgentCredentials = {
  role: StaffAccountRole;
  name: string;
  login: string;
  password: string;
  region: string;
  permissions: AgentPermissions;
};

/** Logins are case-insensitive; the password is always left exactly as entered. */
export function normalizeLogin(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

export function validateAgentDetails(input: AgentCredentials, passwordRequired: boolean): string | null {
  if (input.name.trim().length < 2) return "Xodim ismini kiriting";
  const login = normalizeLogin(input.login);
  if (login.length < 3 || login.length > 40 || !/^[\p{L}\p{N}+._@-]+$/u.test(login)) {
    return "Login 3–40 ta harf, raqam yoki + . _ @ - belgisidan iborat bo'lsin";
  }
  if (input.region.trim().length < 2) return "Biriktirilgan hududni kiriting";
  if ((passwordRequired || input.password.length > 0) && input.password.length < 8) {
    return "Parol kamida 8 ta belgidan iborat bo'lsin";
  }
  if (input.password.length > 72) return "Parol 72 ta belgidan oshmasin";
  return null;
}

/** Auth requires an email internally. A deterministic private address keeps the visible login email-free. */
export async function agentEmail(login: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizeLogin(login));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `agent-${hex}@savdopro.local`;
}
