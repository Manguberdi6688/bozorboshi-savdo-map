import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import {
  allPermissionsFor,
  noPermissions,
  permissionList,
  type AgentPermissions,
  type StaffRole,
} from "@/lib/permissions";

export function AgentPermissionFields({
  role,
  value,
  onChange,
  disabled = false,
}: {
  role: StaffRole;
  value: AgentPermissions;
  onChange: (value: AgentPermissions) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const list = permissionList(role);
  const allSelected = list.every(({ key }) => value[key]);

  return (
    <section className="rounded-2xl border bg-secondary/35 p-4" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="font-bold">Beriladigan dostuplar</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {role === "ekspeditor" ? "Ekspeditor" : role === "operator" ? "Operator" : "Agent"} ko'ra oladigan va bajara oladigan amallarni tanlang.
      </p>

      <div className="mt-4 flex items-center justify-between gap-3 border-b pb-3">
        <label htmlFor={`${id}-all`} className="cursor-pointer text-sm font-semibold">
          Barchasini belgilash
        </label>
        <Switch
          id={`${id}-all`}
          checked={allSelected}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked ? allPermissionsFor(role) : noPermissions())}
        />
      </div>

      <div className="divide-y">
        {list.map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between gap-4 py-3">
            <label htmlFor={`${id}-${key}`} className="min-w-0 cursor-pointer text-sm leading-snug">
              {label}
            </label>
            <Switch
              id={`${id}-${key}`}
              checked={value[key]}
              disabled={disabled}
              onCheckedChange={(checked) => onChange({ ...value, [key]: checked })}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
