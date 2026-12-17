import { format } from "date-fns";
import { uz } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { activePreset, dayOf, parseDay, presetPeriod, PRESETS, type Period } from "@/lib/period";
import { cn } from "@/lib/utils";

function DayButton({
  label,
  day,
  today,
  onPick,
}: {
  label: string;
  day: string;
  today: Date;
  onPick: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const date = parseDay(day) ?? today;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="grid h-12 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-input bg-card px-3 text-left outline-hidden focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block truncate text-[11px] leading-tight text-muted-foreground">{label}</span>
            <span className="block truncate text-sm leading-tight font-semibold tabular">{format(date, "dd.MM.yyyy")}</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={uz}
          selected={date}
          defaultMonth={date}
          disabled={{ after: today }}
          onSelect={(d) => {
            if (!d) return;
            onPick(dayOf(d));
            setOpen(false);
          }}
          className={cn("p-3 pointer-events-auto")}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Quick day buttons plus a start and an end day; `today` comes from the device, so render it only once the page is ready. */
export function PeriodFilter({ period, today, onChange }: { period: Period; today: Date; onChange: (p: Period) => void }) {
  const active = activePreset(period, today);
  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={active === p.key}
            onClick={() => onChange(presetPeriod(p.key, today))}
            className={cn(
              "h-10 rounded-xl border px-1 text-xs font-semibold whitespace-nowrap transition-colors",
              active === p.key ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-foreground",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <DayButton
          label="Boshlanish sanasi"
          day={period.from}
          today={today}
          onPick={(from) => onChange({ from, to: from > period.to ? from : period.to })}
        />
        <DayButton
          label="Tugash sanasi"
          day={period.to}
          today={today}
          onPick={(to) => onChange({ from: to < period.from ? to : period.from, to })}
        />
      </div>
    </div>
  );
}
