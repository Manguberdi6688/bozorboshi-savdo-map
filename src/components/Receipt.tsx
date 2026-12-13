import { CircleCheck, Send } from "lucide-react";
import { toast } from "sonner";
import { ROLE_LABEL } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/me";
import { telegramShareUrl, type ReceiptStaff } from "@/lib/receipt";
import { useData } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Names for the bottom of a receipt: the order's agent (when known) and the person sending it. */
export function useReceiptStaff(): (agentId?: string | null) => ReceiptStaff[] {
  const me = useMe();
  const { data } = useData();
  return (agentId) => {
    const staff: ReceiptStaff[] = [];
    const agent = agentId ? (agentId === me.id ? me.name : data.staff.find((s) => s.id === agentId)?.name) : undefined;
    if (agent) staff.push({ role: ROLE_LABEL.agent, name: agent });
    if (me.role && agentId !== me.id) staff.push({ role: ROLE_LABEL[me.role], name: me.name });
    return staff;
  };
}

/** One tap: copies the receipt and opens Telegram's share screen with it filled in. */
export function TelegramReceiptButton({ text, className }: { text: string; className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("h-11 w-full rounded-xl bg-card font-semibold", className)}
      onClick={() => {
        // Both calls must start inside the tap itself, or the browser blocks them.
        const copied = navigator.clipboard?.writeText(text);
        window.open(telegramShareUrl(text), "_blank", "noopener,noreferrer");
        void copied?.then(
          () => toast.success("Chek nusxalandi"),
          () => undefined,
        );
      }}
    >
      <Send /> Telegram orqali chek yuborish
    </Button>
  );
}

/** Shown in a form's place after a successful save, so the receipt can go out straight away. */
export function ReceiptDone({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 font-bold text-success">
        <CircleCheck className="size-5 shrink-0" /> {title}
      </div>
      <pre className="max-h-64 overflow-y-auto rounded-2xl bg-muted px-4 py-3 font-sans text-sm whitespace-pre-wrap">{text}</pre>
      <TelegramReceiptButton text={text} className="h-12 text-base" />
      <Button type="button" variant="ghost" className="h-11 w-full rounded-xl" onClick={onClose}>
        Yopish
      </Button>
    </div>
  );
}
