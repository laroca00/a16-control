import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A dashboard card: an icon and a name across the top, the content below. */
export function Panel({
  icon: Icon,
  title,
  aside,
  className,
  children,
}: {
  icon: ElementType;
  title: string;
  /** Sits at the right end of the header: a reading, a chip or an action. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4", className)}>
      <header className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[13px] font-medium">
          <Icon aria-hidden="true" strokeWidth={1.75} className="size-4 text-muted-foreground" />
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

const FILL = { fan: "bg-chart-1", heat: "bg-chart-2", primary: "bg-primary", muted: "bg-chart-muted" } as const;
export type Tone = keyof typeof FILL;

/** A horizontal level over a fine scale. */
export function Meter({ value, max, tone, label }: { value: number | null; max: number; tone: Tone; label: string }) {
  const pct = value == null ? 0 : Math.min(Math.max(value / max, 0), 1) * 100;
  return (
    <div className="flex flex-col gap-1">
      <div
        className="meter"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value ?? undefined}
      >
        <span className={FILL[tone]} style={{ width: `${pct}%` }} />
      </div>
      <div className="ticks" aria-hidden="true" />
    </div>
  );
}

/** A figure with its unit set smaller beside it. */
export function Figure({ value, unit, className }: { value: ReactNode; unit?: string; className?: string }) {
  return (
    <span className={cn("font-mono text-[26px] leading-none font-medium tracking-tight tabular-nums", className)}>
      {value ?? "–"}
      {unit && <small className="ml-1 font-sans text-xs font-normal tracking-normal text-muted-foreground">{unit}</small>}
    </span>
  );
}

/** A small status label: a coloured dot and a word. */
export function Chip({ tone = "muted", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border bg-background/60 px-2.5 text-xs whitespace-nowrap text-muted-foreground"
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", FILL[tone])} />
      {children}
    </span>
  );
}

/**
 * A square switch tile, the "system configuration" grid of OEM control
 * centres: icon on top, name and state below; gilt edge while on.
 */
export function ToggleTile({
  icon: Icon,
  label,
  state,
  on,
  disabled,
  onClick,
}: {
  icon: ElementType;
  label: string;
  state: string;
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-[84px] cursor-pointer flex-col justify-between gap-2 rounded-lg border p-3 text-left transition-[background-color,border-color,transform] active:scale-[0.98] disabled:cursor-default disabled:opacity-45",
        on ? "border-primary/45 bg-primary/[0.07]" : "bg-muted/60 enabled:hover:bg-accent",
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className={cn("size-[18px]", on ? "text-primary" : "text-muted-foreground")} />
      <span className="flex flex-col gap-0.5">
        <span className="text-[13px] leading-4 font-medium">{label}</span>
        <span className="text-[11px] leading-4 text-muted-foreground">{state}</span>
      </span>
    </button>
  );
}

/** One choice in a row of mode cards; the row is a radio group. */
export function ModeTile({
  icon: Icon,
  label,
  hint,
  on,
  disabled,
  tone = "primary",
  onClick,
}: {
  icon: ElementType;
  label: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  /** heat marks Max Fan, the one mode drawn in bole. */
  tone?: "primary" | "heat";
  onClick: () => void;
}) {
  const heat = tone === "heat";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-lg border p-3 text-left transition-[background-color,border-color,transform] active:scale-[0.98] disabled:cursor-default disabled:opacity-60",
        on
          ? heat
            ? "border-chart-2/50 bg-chart-2/[0.08]"
            : "border-primary/45 bg-primary/[0.07]"
          : "bg-muted/60 enabled:hover:bg-accent",
      )}
    >
      <span
        className={cn(
          "grid size-8 place-items-center rounded-md transition-colors",
          on ? (heat ? "bg-chart-2 text-white" : "bg-primary text-primary-foreground") : "bg-secondary text-muted-foreground",
        )}
      >
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-4" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13px] leading-4 font-medium">{label}</span>
        {hint && <span className="line-clamp-2 text-[11px] leading-4 text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}
