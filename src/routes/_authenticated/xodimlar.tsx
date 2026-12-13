import { createFileRoute } from "@tanstack/react-router";
import { Pencil, RotateCcw, UserPlus } from "lucide-react";
import { useState } from "react";
import { ROLE_LABEL } from "@/components/AppShell";
import { AgentPermissionFields } from "@/components/AgentPermissions";
import { Card, Empty, Field, FormSheet, PageTitle, PasswordInput, Pill, SelectInput, TextInput } from "@/components/kit";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { guard } from "@/lib/access";
import type { AgentCredentials } from "@/lib/agent-auth";
import { pageHead } from "@/lib/head";
import { useMe } from "@/lib/me";
import { defaultPermissions, permissionsForRole, STAFF_ROLES, type StaffRole } from "@/lib/permissions";
import { useActions, useData, useSubmit } from "@/lib/store";
import type { Role, StaffMember } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/xodimlar")({
  beforeLoad: ({ context }) => guard(context.me, "staff"),
  head: () => pageHead("Xodimlar va sozlamalar", "Agent yaratish, xodimlarga ruxsat berish va boshlang'ich sozlash."),
  component: StaffPage,
});

const asStaffRole = (v: string | null): StaffRole => STAFF_ROLES.find((r) => r === v) ?? "agent";
const FORM_TITLE: Record<StaffRole, [add: string, edit: string]> = {
  agent: ["Xodim qo'shish", "Xodimni tahrirlash"],
  ekspeditor: ["Ekspeditor qo'shish", "Ekspeditorni tahrirlash"],
  operator: ["Operator qo'shish", "Operatorni tahrirlash"],
};

const blankAgent: AgentCredentials = { role: "agent", name: "", login: "", password: "", region: "", permissions: defaultPermissions("agent") };

function StaffPage() {
  const { data } = useData();
  const me = useMe();
  const actions = useActions();
  const submit = useSubmit();
  const [agentOpen, setAgentOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [agent, setAgent] = useState(blankAgent);
  const staff = [...data.staff].sort((a, b) => Number(a.role != null) - Number(b.role != null));
  const waiting = staff.filter((s) => s.role == null).length;

  const setRole = (id: string, role: Role | null, ok: string) => void submit(() => actions.setRole(id, role), ok);
  const patchAgent = (patch: Partial<typeof blankAgent>) => setAgent((old) => ({ ...old, ...patch }));

  function openCreate() {
    setEditing(null);
    setAgent({ ...blankAgent, permissions: defaultPermissions("agent") });
    setAgentOpen(true);
  }

  function openEdit(member: StaffMember) {
    const role = asStaffRole(member.role);
    setEditing(member);
    setAgent({
      role,
      name: member.name,
      login: member.login,
      password: "",
      region: member.region,
      permissions: permissionsForRole(role, member.permissions),
    });
    setAgentOpen(true);
  }

  function saveAgent() {
    if (saving) return;
    setSaving(true);
    void submit(
      () => (editing ? actions.editAgent(editing.id, agent) : actions.addAgent(agent)),
      editing ? "Xodim ma'lumotlari yangilandi" : "Xodim qo'shildi",
      () => setAgentOpen(false),
    ).finally(() => setSaving(false));
  }

  return (
    <div>
      <PageTitle
        title="Xodimlar"
        subtitle={waiting > 0 ? `${waiting} kishi tasdiqlashni kutmoqda` : `${staff.length} ta hisob`}
        action={
          <Button className="h-11 rounded-xl px-4 font-semibold" onClick={openCreate}>
            <UserPlus /> Xodim qo'shish
          </Button>
        }
      />

      {staff.length === 0 ? (
        <Empty>Hozircha hisoblar yo'q</Empty>
      ) : (
        <ul className="space-y-3">
          {staff.map((s) => (
            <li key={s.id}>
              <Card>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-bold">
                      {s.name}
                      {s.id === me.id ? <span className="font-normal text-muted-foreground"> (siz)</span> : null}
                    </h2>
                    {s.role != null && s.role !== "rahbar" ? (
                      <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                        <div className="truncate">Login: {s.login || "belgilanmagan"}</div>
                        <div className="truncate">Hudud: {s.region || "belgilanmagan"}</div>
                      </div>
                    ) : (
                      <div className="truncate text-sm text-muted-foreground">{s.email}</div>
                    )}
                  </div>
                  <Pill tone={s.role === "rahbar" ? "success" : s.role == null ? "warning" : "muted"}>
                    {s.role ? ROLE_LABEL[s.role] : "Kutmoqda"}
                  </Pill>
                </div>
                {s.id !== me.id ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                    {s.role != null && s.role !== "rahbar" ? (
                      <Button variant="secondary" className="h-10 rounded-xl px-4 font-semibold" onClick={() => openEdit(s)}>
                        <Pencil /> Tahrirlash
                      </Button>
                    ) : null}
                    {s.role !== "agent" ? (
                      <Button
                        variant={s.role == null ? "default" : "secondary"}
                        className="h-10 rounded-xl px-4 font-semibold"
                        onClick={() => setRole(s.id, "agent", `${s.name} endi Agent`)}
                      >
                        Agent qilish
                      </Button>
                    ) : null}
                    {s.role !== "ekspeditor" ? (
                      <Button
                        variant="secondary"
                        className="h-10 rounded-xl px-4 font-semibold"
                        onClick={() => setRole(s.id, "ekspeditor", `${s.name} endi Ekspeditor`)}
                      >
                        Ekspeditor qilish
                      </Button>
                    ) : null}
                    {s.role !== "operator" ? (
                      <Button
                        variant="secondary"
                        className="h-10 rounded-xl px-4 font-semibold"
                        onClick={() => setRole(s.id, "operator", `${s.name} endi Operator`)}
                      >
                        Operator qilish
                      </Button>
                    ) : null}
                    {s.role !== "rahbar" ? (
                      <Button
                        variant="secondary"
                        className="h-10 rounded-xl px-4 font-semibold"
                        onClick={() => setRole(s.id, "rahbar", `${s.name} endi Rahbar`)}
                      >
                        Rahbar qilish
                      </Button>
                    ) : null}
                    {s.role != null ? (
                      <Button
                        variant="ghost"
                        className="h-10 rounded-xl px-4 font-semibold text-destructive"
                        onClick={() => setRole(s.id, null, `${s.name} ruxsati olib tashlandi`)}
                      >
                        Ruxsatni olib tashlash
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <FormSheet
        open={agentOpen}
        onOpenChange={(open) => !saving && setAgentOpen(open)}
        title={FORM_TITLE[agent.role][editing ? 1 : 0]}
        description={editing ? "Rol, login, hudud, parol yoki dostuplarni yangilang." : "Xodim shu login va parol bilan kiradi."}
      >
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            saveAgent();
          }}
        >
          <fieldset disabled={saving} className="space-y-4" aria-busy={saving}>
          <Field label="Rol">
            <SelectInput value={agent.role} onChange={(e) => {
              // Each role starts from its own set of switches.
              const role = asStaffRole(e.target.value);
              if (role !== agent.role) patchAgent({ role, permissions: defaultPermissions(role) });
            }}>
              <option value="agent">Agent</option>
              <option value="ekspeditor">Ekspeditor</option>
              <option value="operator">Operator</option>
            </SelectInput>
          </Field>
          <Field label="Xodim ismi">
            <TextInput
              autoComplete="off"
              value={agent.name}
              onChange={(e) => patchAgent({ name: e.target.value })}
              placeholder="Ism va familiya"
              maxLength={80}
            />
          </Field>
          <Field label="Login">
            <TextInput
              autoComplete="off"
              autoCapitalize="none"
              value={agent.login}
              onChange={(e) => patchAgent({ login: e.target.value })}
              placeholder="Login yoki telefon raqam"
              maxLength={40}
            />
          </Field>
          <Field label={editing ? "Yangi parol (ixtiyoriy)" : "Parol"}>
            <PasswordInput
              autoComplete="new-password"
              value={agent.password}
              onChange={(e) => patchAgent({ password: e.target.value })}
              placeholder={editing ? "O'zgartirmaslik uchun bo'sh qoldiring" : "Kamida 8 ta belgi"}
              maxLength={72}
            />
          </Field>
          <Field label="Biriktirilgan hudud">
            <TextInput
              autoComplete="off"
              value={agent.region}
              onChange={(e) => patchAgent({ region: e.target.value })}
              placeholder="Masalan, Qarshi"
              maxLength={80}
            />
          </Field>
          <AgentPermissionFields
            role={agent.role}
            disabled={saving}
            value={agent.permissions}
            onChange={(permissions) => patchAgent({ permissions })}
          />
          <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold">
            {saving ? "Saqlanmoqda…" : editing ? "Saqlash" : "Xodim yaratish"}
          </Button>
          </fieldset>
        </form>
      </FormSheet>

      <h2 className="mt-8 mb-2 font-bold">Sozlamalar</h2>
      <Card>
        <h3 className="font-bold">Boshlang'ich sozlash</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Sinov ma'lumotlarini o'chiradi: barcha tovarlar, do'konlar, buyurtmalar, qarzlar, kassa amaliyotlari va
          tashriflar. Xodimlar hisoblari va rollari saqlanib qoladi.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="mt-4 h-11 rounded-xl px-4 font-semibold">
              <RotateCcw /> Boshlang'ich sozlash
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Barcha ma'lumotlar o'chirilsinmi?</AlertDialogTitle>
              <AlertDialogDescription>
                Tovarlar, do'konlar, buyurtmalar, qarzlar, kassa va tashriflar butun jamoa uchun o'chadi. Buni ortga
                qaytarib bo'lmaydi.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Bekor qilish</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => void submit(() => actions.resetData(), "Ma'lumotlar tozalandi")}
              >
                Ha, o'chirish
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>
    </div>
  );
}
