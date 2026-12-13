import type { FanMode, Telemetry } from "@/api";
import { useT, type Key } from "@/i18n";
import { Fan, Snowflake, Spline, Wind } from "lucide-react";
import { ModeTile } from "@/components/dash";
import { Segmented } from "@/components/ui/segmented";

const MODES: { id: FanMode; label: Key }[] = [
  { id: "quiet", label: "fanModeQuiet" },
  { id: "auto", label: "fanModeAuto" },
  { id: "curve", label: "fanModeCurve" },
  { id: "max", label: "fanModeMax" },
];

type Props = {
  telemetry: Telemetry | null;
  busy: boolean;
  onChange: (mode: FanMode) => void;
};

export function FanModeSwitch({ telemetry, busy, onChange }: Props) {
  const t = useT();
  const current = telemetry?.fanMode ?? null;
  return (
    <Segmented
      aria-label={t("fanModeLabel")}
      fill
      size="lg"
      className="w-full"
      options={MODES.map((m) => ({ value: m.id, label: t(m.label) }))}
      value={current}
      disabled={!telemetry || busy}
      onChange={(m) => current !== m && onChange(m)}
    />
  );
}

const TILES: { id: FanMode; label: Key; hint: Key; icon: typeof Fan }[] = [
  { id: "quiet", label: "fanModeQuiet", hint: "fanQuietHint", icon: Snowflake },
  { id: "auto", label: "fanModeAuto", hint: "fanAutoHint", icon: Wind },
  { id: "curve", label: "fanModeCurve", hint: "fanCurveHint", icon: Spline },
  { id: "max", label: "fanModeMax", hint: "fanMaxHint", icon: Fan },
];

/** The four fan modes as cards, two by two; Max is the one drawn in bole. */
export function FanModeTiles({ telemetry, busy, onChange }: Props) {
  const t = useT();
  const current = telemetry?.fanMode ?? null;
  return (
    <div role="radiogroup" aria-label={t("fanModeLabel")} className="grid w-full grid-cols-2 gap-2">
      {TILES.map((m) => (
        <ModeTile
          key={m.id}
          icon={m.icon}
          label={t(m.label)}
          hint={t(m.hint)}
          tone={m.id === "max" ? "heat" : "primary"}
          on={current === m.id}
          disabled={!telemetry || busy}
          onClick={() => current !== m.id && onChange(m.id)}
        />
      ))}
    </div>
  );
}
