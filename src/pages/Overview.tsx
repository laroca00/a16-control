import { useEffect, useState } from "react";
import {
  BatteryCharging,
  BatteryMedium,
  Cpu,
  Fan,
  Gauge as GaugeIcon,
  Gpu,
  Keyboard,
  Leaf,
  Lightbulb,
  LockKeyhole,
  Monitor,
  MonitorOff,
  Rocket,
  SlidersHorizontal,
  Touchpad,
  Zap,
} from "lucide-react";
import { api, type DisplayView, type Telemetry, type UiMode } from "@/api";
import { Chip, Figure, Meter, ModeTile, Panel, ToggleTile, type Tone } from "@/components/dash";
import { FanModeTiles } from "@/components/FanModeSwitch";
import { useHardware } from "@/components/HardwareSections";
import { MaxFanButton } from "@/components/MaxFanButton";
import { Sparkline } from "@/components/Sparkline";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import type { useFanControl } from "@/hooks/useFanControl";
import { useKeyboard } from "@/hooks/useKeyboard";
import { usePower } from "@/hooks/usePower";
import { useSystem } from "@/hooks/useSystem";
import { useT, type Key } from "@/i18n";

type Control = ReturnType<typeof useFanControl>;
export type DetailPage = "fan" | "power" | "keyboard" | "display";

const RPM_MAX = 6400;

function useDisplay() {
  const [d, setD] = useState<DisplayView | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .getDisplay()
      .then((v) => alive && setD(v))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const run = (p: Promise<DisplayView>) => void p.then(setD).catch(() => {});
  return { d, setD, run };
}

/** One live reading: the figure, its level on a scale and three minutes of history. */
function Readout({
  icon,
  title,
  value,
  unit,
  max,
  tone,
  series,
  sub,
}: {
  icon: typeof Cpu;
  title: string;
  value: number | null;
  unit: string;
  max: number;
  tone: Extract<Tone, "fan" | "heat">;
  series: number[];
  sub: string;
}) {
  return (
    <Panel icon={icon} title={title} aside={<span className="text-xs text-muted-foreground">{sub}</span>} className="gap-2.5">
      <Figure value={value} unit={unit} />
      <Meter value={value} max={max} tone={tone} label={title} />
      <div className="relative h-10">
        <Sparkline values={series} max={max} label={title} tone={tone} area className="absolute inset-0 h-full w-full" />
      </div>
    </Panel>
  );
}

const POWER_MODES: { id: UiMode; label: Key; hint: Key; icon: typeof Leaf }[] = [
  { id: "battery", label: "modeBattery", hint: "modeBatteryHint", icon: Leaf },
  { id: "auto", label: "modeAuto", hint: "modeAutoHint", icon: GaugeIcon },
  { id: "performance", label: "modePerformance", hint: "modePerformanceHint", icon: Rocket },
];

const REASONS: Record<string, Key> = {
  userBattery: "reasonUserBattery",
  userPerformance: "reasonUserPerformance",
  autoAc: "reasonAutoAc",
  autoDc: "reasonAutoDc",
  autoLowBattery: "reasonAutoLowBattery",
  autoGame: "reasonAutoGame",
};

const LIMITS: { key: "fppt" | "sppt" | "spl"; label: Key }[] = [
  { key: "fppt", label: "limitBurst" },
  { key: "sppt", label: "limitSlow" },
  { key: "spl", label: "limitSustained" },
];

const CHARGE_LIMITS = [60, 80, 100];

const peak = (xs: number[]) => (xs.length ? Math.max(...xs) : null);

export function Overview({
  control,
  history,
  onOpen,
}: {
  control: Control;
  history: Telemetry[];
  onOpen: (page: DetailPage) => void;
}) {
  const t = useT();
  const { telemetry, busy, error, unreachable, toggle } = control;
  const { power, setMode } = usePower();
  const hardware = useHardware();
  const [kb, setKb] = useKeyboard();
  const { d, setD, run } = useDisplay();
  const sys = useSystem();
  const [brightness, setBrightness] = useState<number | null>(null);

  const hw = hardware.hw;
  const kbLit = (kb?.brightness ?? 0) > 0;
  const series = (pick: (s: Telemetry) => number) => history.map(pick);

  const status = error
    ? t("errorGeneric", { error })
    : unreachable
      ? t("unreachable", { error: unreachable })
      : telemetry?.fanMode === "max"
        ? t("statusMax")
        : telemetry?.fanMode === "quiet"
          ? t("statusQuiet")
          : telemetry?.fanMode === "curve"
            ? t("statusCurve")
            : t("statusAuto");

  const nextRate = () => {
    if (!d || d.rates.length < 2) return;
    const i = d.rates.indexOf(d.refresh ?? d.rates[0]);
    run(api.setRefreshRate(d.rates[(i + 1) % d.rates.length]));
  };

  const commitBrightness = () => {
    if (brightness == null) return;
    const value = brightness;
    setBrightness(null);
    setD((v) => (v ? { ...v, brightness: value } : v));
    run(api.setBrightness(value));
  };

  const b = hw?.battery;
  const health = b ? Math.round((b.full / b.design) * 100) : null;
  const pct = sys?.batteryPct ?? null;

  return (
    <div className="@container">
    <div className="grid grid-cols-12 gap-3">
      {/* Fan control: the dial leads the page. */}
      <Panel
        icon={Fan}
        title={t("navFan")}
        className="col-span-12 items-stretch @2xl:col-span-5 @2xl:row-span-2"
        aside={
          <Button variant="ghost" size="sm" onClick={() => onOpen("fan")}>
            {t("details")}
          </Button>
        }
      >
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <MaxFanButton telemetry={telemetry} busy={busy} onToggle={toggle} />
          <FanModeTiles telemetry={telemetry} busy={busy} onChange={toggle} />
          <p className="max-w-[36ch] text-center text-xs leading-5 text-muted-foreground">{status}</p>
        </div>
      </Panel>

      {/* Live readings. */}
      <div className="col-span-12 grid grid-cols-2 gap-3 @2xl:col-span-7">
        <Readout
          icon={Cpu}
          title={t("cpu")}
          value={telemetry?.cpuTemp ?? null}
          unit="°C"
          max={100}
          tone="heat"
          series={series((s) => s.cpuTemp)}
          sub={telemetry ? t("fanDuty", { value: telemetry.cpuDuty }) : "–"}
        />
        <Readout
          icon={Gpu}
          title={t("gpu")}
          value={telemetry?.gpuTemp ?? null}
          unit="°C"
          max={100}
          tone="heat"
          series={series((s) => s.gpuTemp)}
          sub={telemetry ? t("fanDuty", { value: telemetry.gpuDuty }) : "–"}
        />
        <Readout
          icon={Fan}
          title={t("fan1")}
          value={telemetry?.rpm1 ?? null}
          unit={t("rpmUnit")}
          max={RPM_MAX}
          tone="fan"
          series={series((s) => s.rpm1)}
          sub={t("peak", { value: peak(series((s) => s.rpm1)) ?? "–" })}
        />
        <Readout
          icon={Fan}
          title={t("fan2")}
          value={telemetry?.rpm2 ?? null}
          unit={t("rpmUnit")}
          max={RPM_MAX}
          tone="fan"
          series={series((s) => s.rpm2)}
          sub={t("peak", { value: peak(series((s) => s.rpm2)) ?? "–" })}
        />
      </div>

      {/* Power mode as cards, with what it lets the processor draw. */}
      <Panel
        icon={Zap}
        title={t("modeLabel")}
        className="col-span-12 @2xl:col-span-7"
        aside={
          <Button variant="ghost" size="sm" onClick={() => onOpen("power")}>
            {t("details")}
          </Button>
        }
      >
        <div role="radiogroup" aria-label={t("modeLabel")} className="grid grid-cols-3 gap-2">
          {POWER_MODES.map((m) => (
            <ModeTile
              key={m.id}
              icon={m.icon}
              label={t(m.label)}
              hint={t(m.hint)}
              on={power?.mode === m.id}
              disabled={!power}
              onClick={() => power?.mode !== m.id && setMode(m.id)}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
          <span className="text-xs text-muted-foreground">{power?.reason ? t(REASONS[power.reason]) : "–"}</span>
          {power?.limits && (
            <dl className="flex gap-4">
              {LIMITS.map((l) => (
                <div key={l.key} className="flex items-baseline gap-1.5">
                  <dt className="text-[11px] text-muted-foreground">{t(l.label)}</dt>
                  <dd className="font-mono text-[13px] font-medium tabular-nums">
                    {t("wattValue", { value: Math.round(power.limits![l.key] / 1000) })}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Panel>

      {/* The switches people reach for mid-game. */}
      <Panel icon={SlidersHorizontal} title={t("overviewQuick")} className="col-span-12">
        <div className="grid grid-cols-3 gap-2 @2xl:grid-cols-6">
          {hw?.toggles.winLock !== undefined && (
            <ToggleTile
              icon={LockKeyhole}
              label={t("tileWinKey")}
              state={hw.toggles.winLock ? t("stateLocked") : t("stateUnlocked")}
              on={hw.toggles.winLock}
              disabled={!hw.supported}
              onClick={() => hardware.run(api.setHwToggle("winLock", !hw.toggles.winLock))}
            />
          )}
          {hw?.toggles.touchpad !== undefined && (
            <ToggleTile
              icon={Touchpad}
              label={t("toggleTouchpad")}
              state={hw.toggles.touchpad ? t("fanOn") : t("fanOff")}
              on={hw.toggles.touchpad}
              disabled={!hw.supported}
              onClick={() => hardware.run(api.setHwToggle("touchpad", !hw.toggles.touchpad))}
            />
          )}
          <ToggleTile
            icon={Keyboard}
            label={t("tileKbLight")}
            state={kb ? (kbLit ? t("pctValue", { value: kb.brightness }) : t("fanOff")) : "–"}
            on={kbLit}
            disabled={!kb}
            onClick={() => void api.setKeyboardBrightness(kbLit ? 0 : 100).then(setKb).catch(() => {})}
          />
          {hw?.toggles.powerLed !== undefined && (
            <ToggleTile
              icon={Lightbulb}
              label={t("togglePowerLed")}
              state={hw.toggles.powerLed ? t("fanOn") : t("fanOff")}
              on={hw.toggles.powerLed}
              disabled={!hw.supported}
              onClick={() => hardware.run(api.setHwToggle("powerLed", !hw.toggles.powerLed))}
            />
          )}
          <ToggleTile
            icon={Monitor}
            label={t("dispRefresh")}
            state={d?.refresh ? t("hzValue", { value: d.refresh }) : "–"}
            on={d?.refresh != null && d.refresh === Math.max(...d.rates)}
            disabled={!d || d.rates.length < 2}
            onClick={nextRate}
          />
          <ToggleTile
            icon={MonitorOff}
            label={t("tileScreenOff")}
            state={t("tileScreenOffState")}
            on={false}
            onClick={() => void api.screenOff()}
          />
        </div>
      </Panel>

      {/* Battery: charge, where charging stops and how worn the cells are. */}
      <Panel
        icon={sys?.onAc ? BatteryCharging : BatteryMedium}
        title={t("overviewBattery")}
        className="col-span-12 @xl:col-span-6"
        aside={sys?.onAc != null && <Chip tone={sys.onAc ? "fan" : "primary"}>{sys.onAc ? t("onAc") : t("onBattery")}</Chip>}
      >
        <div className="flex items-end justify-between gap-4">
          <Figure value={pct ?? "–"} unit="%" />
          <span className="text-xs text-muted-foreground">
            {health != null && t("healthValue", { value: health })}
            {b?.cycles != null && ` · ${t("batteryCycles")} ${b.cycles}`}
          </span>
        </div>
        <Meter value={pct} max={100} tone={sys?.onAc ? "fan" : "primary"} label={t("overviewBattery")} />
        {hw?.supported && (
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <span id="ov-charge" className="text-[13px]">
              {t("chargeTitle")}
            </span>
            <Segmented
              aria-labelledby="ov-charge"
              options={CHARGE_LIMITS.map((v) => ({ value: v, label: v === 100 ? t("chargeFull") : t("pctValue", { value: v }) }))}
              value={hw.chargeLimit}
              onChange={(limit) => hardware.run(api.setChargeLimit(limit))}
            />
          </div>
        )}
      </Panel>

      {/* Display: brightness and refresh rate, with the GPU the panel runs on. */}
      <Panel
        icon={Monitor}
        title={t("navDisplay")}
        className="col-span-12 @xl:col-span-6"
        aside={
          hw?.gpuActive && (
            <Chip tone={hw.gpuActive === "discrete" ? "heat" : "fan"} title={t("gpuModeTitle")}>
              {t(hw.gpuActive === "discrete" ? "gpuDiscrete" : "gpuHybrid")}
            </Chip>
          )
        }
      >
        <div className="flex items-end justify-between gap-4">
          <Figure value={brightness ?? d?.brightness ?? "–"} unit="%" />
          <span className="text-xs text-muted-foreground">{d?.refresh ? t("hzValue", { value: d.refresh }) : ""}</span>
        </div>
        <Slider
          label={t("dispBrightness")}
          min={5}
          max={100}
          step={5}
          value={brightness ?? d?.brightness ?? 50}
          output={`${brightness ?? d?.brightness ?? "–"}%`}
          disabled={d?.brightness == null}
          onChange={setBrightness}
          onCommit={commitBrightness}
        />
        {d && d.rates.length > 1 && (
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <span id="ov-refresh" className="text-[13px]">
              {t("dispRefresh")}
            </span>
            <Segmented
              aria-labelledby="ov-refresh"
              options={d.rates.map((hz) => ({ value: hz, label: t("hzValue", { value: hz }) }))}
              value={d.refresh}
              onChange={(hz) => run(api.setRefreshRate(hz))}
            />
          </div>
        )}
      </Panel>
    </div>
    </div>
  );
}
