import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { agentCredentialsSchema, agentEmail, normalizeLogin, validateAgentDetails, type AgentCredentials } from "./agent-auth";
import { permissionsForRole, STAFF_ROLES } from "./permissions";

type AgentResult = { ok: true } | { ok: false; error: string };
const GENERIC = "Xodimni saqlab bo'lmadi. Qayta urinib ko'ring.";

export const createAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AgentCredentials) => agentCredentialsSchema.parse(input))
  .handler(async ({ data, context }): Promise<AgentResult> => {
    const { data: director, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "rahbar",
    });
    if (roleError || director !== true) return { ok: false, error: "Faqat rahbar xodim qo'sha oladi" };

    const invalid = validateAgentDetails(data, true);
    if (invalid) return { ok: false, error: invalid };
    const login = normalizeLogin(data.login);

    const existing = await context.supabase.from("profiles").select("id").eq("login", login).maybeSingle();
    if (existing.error) return { ok: false, error: GENERIC };
    if (existing.data) return { ok: false, error: "Bu login band. Boshqa login kiriting." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const created = await supabaseAdmin.auth.admin.createUser({
      email: await agentEmail(login),
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name.trim() },
    });
    if (created.error || !created.data.user) {
      console.error(created.error);
      return { ok: false, error: "Bu login band yoki parol qabul qilinmadi." };
    }

    const userId = created.data.user.id;
    const profile = await supabaseAdmin.from("profiles").upsert(
      {
        id: userId,
        email: created.data.user.email ?? (await agentEmail(login)),
        name: data.name.trim(),
        login,
        region: data.region.trim(),
        permissions: permissionsForRole(data.role, data.permissions),
      },
      { onConflict: "id" },
    );
    const role = profile.error
      ? { error: profile.error }
      : await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: data.role });
    if (role.error) {
      console.error(role.error);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false, error: GENERIC };
    }
    return { ok: true };
  });

export const updateAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AgentCredentials & { id: string }) => agentCredentialsSchema.extend({ id: z.uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<AgentResult> => {
    const { data: director, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "rahbar",
    });
    if (roleError || director !== true) return { ok: false, error: "Faqat rahbar xodimni tahrirlay oladi" };

    const invalid = validateAgentDetails(data, false);
    if (invalid) return { ok: false, error: invalid };
    const login = normalizeLogin(data.login);

    const [targetRole, oldProfile, conflict] = await Promise.all([
      context.supabase.from("user_roles").select("role").eq("user_id", data.id).in("role", [...STAFF_ROLES]).maybeSingle(),
      context.supabase.from("profiles").select("name, login, region, permissions").eq("id", data.id).single(),
      context.supabase.from("profiles").select("id").eq("login", login).neq("id", data.id).maybeSingle(),
    ]);
    if (targetRole.error || oldProfile.error || conflict.error) return { ok: false, error: GENERIC };
    if (!targetRole.data || !oldProfile.data) return { ok: false, error: "Xodim topilmadi" };
    if (conflict.data) return { ok: false, error: "Bu login band. Boshqa login kiriting." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const previous = oldProfile.data;
    const profile = await supabaseAdmin
      .from("profiles")
      .update({ name: data.name.trim(), login, region: data.region.trim(), permissions: permissionsForRole(data.role, data.permissions) })
      .eq("id", data.id);
    if (profile.error) {
      console.error(profile.error);
      return { ok: false, error: "Bu login band. Boshqa login kiriting." };
    }

    const previousRole = targetRole.data.role;
    const changedRole = await supabaseAdmin.from("user_roles").update({ role: data.role }).eq("user_id", data.id);
    if (changedRole.error) {
      console.error(changedRole.error);
      await supabaseAdmin.from("profiles").update(previous).eq("id", data.id);
      return { ok: false, error: GENERIC };
    }

    const auth = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      email: await agentEmail(login),
      email_confirm: true,
      user_metadata: { name: data.name.trim() },
      ...(data.password ? { password: data.password } : {}),
    });
    if (auth.error) {
      console.error(auth.error);
      await supabaseAdmin.from("profiles").update(previous).eq("id", data.id);
      await supabaseAdmin.from("user_roles").update({ role: previousRole }).eq("user_id", data.id);
      return { ok: false, error: "Yangi login yoki parolni saqlab bo'lmadi." };
    }
    return { ok: true };
  });
