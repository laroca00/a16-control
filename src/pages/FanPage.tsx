import { useEffect, useState, type ReactNode } from "react";
import { api, type FanCurve, type Telemetry } from "@/api";
import { FanModeTiles } from "@/components/FanModeSwitch";
import { MaxFanButton } from "@/components/MaxFanButton";
import { Sparkline } from "@/components/Sparkline";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import type { useFanControl } from "@/hooks/useFanControl";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

type Control = ReturnType<typeof useFanControl>;

const LEGEND = { fan: "bg-chart-1", heat: "bg-chart-2", muted: "bg-chart-muted" } as const;

function ChartGroup({
  title,
  series,
  scale,
  children,
}: {
  title: string;
  series: { label: string; tone: keyof typeof LEGEND }[];
  /** The top of the scale, written in the chart's corner. */
  scale: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <CardTitle>{title}</CardTitle>
        <ul className="flex gap-4 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span className={cn("h-0.5 w-3 rounded-full", LEGEND[s.tone])} />
              {s.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="chart-grid relative min-h-24 flex-1 rounded-lg border bg-background">
        <span className="absolute top-1.5 right-2 font-mono text-[10px] text-muted-foreground/70">{scale}</span>
        {children}
      </div>
    </section>
  );
}

// Match the backend: Quiet 40-75 °C, Max 60-95 °C, at least 10 °C apart.
const GAP = 10;

/** Two thresholds; each write happens where the drag ends. */
function CurveEditor() {
  const t = useT();
  const [curve, setCurve] = useState<FanCurve | null>(null);

  useEffect(() => {
    api.getFanCurve().then(setCurve).catch(() => {});
  }, []);

  if (!curve) return null;
  const commit = () => void api.setFanCurve(curve).then(setCurve).catch(() => {});
  return (
    <div className="flex w-full flex-col gap-3">
      <CardTitle>{t("curveTitle")}</CardTitle>
      <Slider
        label={t("curveQuiet")}
        min={40}
        max={75}
        step={5}
        value={curve.quietBelow}
        output={t("tempValue", { value: curve.quietBelow })}
        onChange={(v) => setCurve({ quietBelow: v, maxFrom: Math.max(curve.maxFrom, v + GAP) })}
        onCommit={commit}
      />
      <Slider
        label={t("curveMax")}
        min={60}
        max={95}
        step={5}
        value={curve.maxFrom}
        output={t("tempValue", { value: curve.maxFrom })}
        onChange={(v) => setCurve({ maxFrom: v, quietBelow: Math.min(curve.quietBelow, v - GAP) })}
        onCommit={commit}
      />
      <CardDescription className="text-xs">{t("curveBody")}</CardDescription>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card px-3.5 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-xl leading-none font-medium tabular-nums">{value}</dd>
      <dd className="text-[11px] text-muted-foreground">{sub}</dd>
    </div>
  );
}

export function FanPage({ control, history }: { control: Control; history: Telemetry[] }) {
  const t = useT();
  const { telemetry, busy, toggle } = control;
  const current = telemetry?.fanMode ?? null;
  const top = (pick: (s: Telemetry) => number) => (history.length ? Math.max(...history.map(pick)) : null);
  const peakText = (v: number | null, f: (v: number) => string) => t("peak", { value: v == null ? "–" : f(v) });
  const rpm = (v: number) => String(v);
  const temp = (v: number) => t("tempValue", { value: v });

  return (
    <div className="flex flex-1 flex-col gap-3">
      <dl className="grid grid-cols-4 gap-3">
        <Stat label={t("fan1")} value={telemetry ? t("fanSpeedNow", { value: telemetry.rpm1 }) : "–"} sub={peakText(top((s) => s.rpm1), rpm)} />
        <Stat label={t("fan2")} value={telemetry ? t("fanSpeedNow", { value: telemetry.rpm2 }) : "–"} sub={peakText(top((s) => s.rpm2), rpm)} />
        <Stat label={t("cpu")} value={telemetry ? temp(telemetry.cpuTemp) : "–"} sub={peakText(top((s) => s.cpuTemp), temp)} />
        <Stat label={t("gpu")} value={telemetry ? temp(telemetry.gpuTemp) : "–"} sub={peakText(top((s) => s.gpuTemp), temp)} />
      </dl>
      <div className="grid min-h-[420px] flex-1 grid-cols-[minmax(280px,320px)_minmax(0,1fr)] gap-3">
        <Card className="items-center gap-5 p-5">
          <MaxFanButton telemetry={telemetry} busy={busy} onToggle={toggle} />
          <FanModeTiles telemetry={telemetry} busy={busy} onChange={toggle} />
          {current === "curve" && <CurveEditor />}
        </Card>
        <Card className="gap-5">
          <ChartGroup
            title={t("fanSpeedChart")}
            scale="6400"
            series={[
              { label: t("fan1"), tone: "fan" },
              { label: t("fan2"), tone: "muted" },
            ]}
          >
            <Sparkline values={history.map((s) => s.rpm1)} max={6400} label={t("fan1")} tone="fan" />
            <Sparkline values={history.map((s) => s.rpm2)} max={6400} label={t("fan2")} tone="muted" />
          </ChartGroup>
          <ChartGroup
            title={t("tempChart")}
            scale="100°C"
            series={[
              { label: t("cpu"), tone: "heat" },
              { label: t("gpu"), tone: "muted" },
            ]}
          >
            <Sparkline values={history.map((s) => s.cpuTemp)} max={100} label={t("cpu")} tone="heat" />
            <Sparkline values={history.map((s) => s.gpuTemp)} max={100} label={t("gpu")} tone="muted" />
          </ChartGroup>
          <CardDescription className="text-xs">{t("fanHistory")}</CardDescription>
        </Card>
      </div>
    </div>
  );
}
