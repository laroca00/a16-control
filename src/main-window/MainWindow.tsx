import { useCallback, useEffect, useState } from "react";
import { Fan, Keyboard, LayoutDashboard, Monitor, Settings, Zap } from "lucide-react";
import { api, type FanMode, type SystemView, type Telemetry, type UiMode } from "@/api";
import { Chip, Meter } from "@/components/dash";
import { TitleBar } from "@/components/TitleBar";
import { KeyboardLightNotice, SetupNotice, UnsupportedNotice, UpdateNotice } from "@/components/Notices";
import { SidebarNav, type NavGroupData, type NavItemData } from "@/components/ui/dashboard-sidebar";
import { useFanControl } from "@/hooks/useFanControl";
import { useHistory } from "@/hooks/useHistory";
import { useKeyboard } from "@/hooks/useKeyboard";
import { usePower } from "@/hooks/usePower";
import { useSystem } from "@/hooks/useSystem";
import { useT, type Key } from "@/i18n";
import { useUpdate } from "@/lib/update";
import { cn } from "@/lib/utils";
import { FanPage } from "@/pages/FanPage";
import { PowerPage } from "@/pages/PowerPage";
import { KeyboardPage } from "@/pages/KeyboardPage";
import { DisplayPage } from "@/pages/DisplayPage";
import { Overview } from "@/pages/Overview";
import { SettingsPage } from "@/pages/SettingsPage";

export type Page = "overview" | "fan" | "power" | "keyboard" | "display" | "settings";

const PAGES: { id: Page; label: Key; icon: NavItemData["icon"] }[] = [
  { id: "overview", label: "navOverview", icon: LayoutDashboard },
  { id: "fan", label: "navFan", icon: Fan },
  { id: "power", label: "navPower", icon: Zap },
  { id: "keyboard", label: "navKeyboard", icon: Keyboard },
  { id: "display", label: "navDisplay", icon: Monitor },
  { id: "settings", label: "navSettings", icon: Settings },
];

const POWER_SHORT: Record<UiMode, Key> = { battery: "modeBattery", auto: "modeAuto", performance: "modePerformance" };

const MODE_LABEL: Record<FanMode, Key> = { max: "fanMax", auto: "fanModeAuto", quiet: "fanModeQuiet", curve: "fanModeCurve" };

/** The product name over the live fan mode; the dot is bole while Max Fan holds the fans. */
function Brand({ mode }: { mode: FanMode | null }) {
  const t = useT();
  return (
    <div className="mb-4 flex items-center gap-3 py-2" data-tauri-drag-region>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0 rounded-md bg-secondary p-1.5 text-primary" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" transform="rotate(135 16 16)">
          <circle cx="16" cy="16" r="12" strokeDasharray="56.5 100" />
          <circle cx="16" cy="16" r="6.5" strokeDasharray="30.6 100" />
        </g>
      </svg>
      <div className="flex min-w-0 flex-col gap-1 overflow-hidden whitespace-nowrap" data-tauri-drag-region>
        <span className="text-[13px] leading-none font-medium">{t("appName")}</span>
        <span className="flex items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
          <span
            className={cn("size-1.5 rounded-full", mode === "max" ? "bg-chart-2" : mode ? "bg-chart-1" : "bg-chart-muted")}
          />
          {mode ? t(MODE_LABEL[mode]) : "–"}
        </span>
      </div>
    </div>
  );
}

/** The laptop and its three key readings, at the foot of the sidebar. */
function DeviceCard({ telemetry, sys }: { telemetry: Telemetry | null; sys: SystemView | null }) {
  const t = useT();
  const rows = [
    { label: t("cpu"), value: telemetry?.cpuTemp ?? null, text: telemetry ? t("tempValue", { value: telemetry.cpuTemp }) : "–", max: 100, tone: "heat" as const },
    { label: t("gpu"), value: telemetry?.gpuTemp ?? null, text: telemetry ? t("tempValue", { value: telemetry.gpuTemp }) : "–", max: 100, tone: "heat" as const },
    {
      label: t("navFan"),
      value: telemetry ? Math.round((telemetry.rpm1 + telemetry.rpm2) / 2) : null,
      text: telemetry ? String(Math.round((telemetry.rpm1 + telemetry.rpm2) / 2)) : "–",
      max: 6400,
      tone: "fan" as const,
    },
    {
      label: sys?.onAc ? t("onAc") : t("overviewBattery"),
      value: sys?.batteryPct ?? null,
      text: sys?.batteryPct != null ? t("pctValue", { value: sys.batteryPct }) : "–",
      max: 100,
      tone: "primary" as const,
    },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-sidebar-border bg-background/50 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">{t("device")}</span>
        <span className="text-[11px] text-muted-foreground">{t("live")}</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-[11px]">
            <span className="text-muted-foreground">{r.label}</span>
            <span className="font-mono tabular-nums">{r.text}</span>
          </div>
          <Meter value={r.value} max={r.max} tone={r.tone} label={r.label} />
        </div>
      ))}
    </div>
  );
}

const SIDEBAR_KEY = "gienemy.sidebarCollapsed";

/** Whether the sidebar is a rail of icons; remembered between launches, Ctrl+B flips it. */
function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");
  const toggle = useCallback(() => setCollapsed((c) => !c), []);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return [collapsed, toggle] as const;
}

export function MainWindow() {
  const t = useT();
  const [page, setPage] = useState<Page>("overview");
  const [collapsed, toggleSidebar] = useSidebarCollapsed();
  const control = useFanControl();
  const history = useHistory(control.telemetry);
  const tm = control.telemetry;
  const { power } = usePower();
  const [kb] = useKeyboard();
  const sys = useSystem();
  const [refresh, setRefresh] = useState<number | null>(null);
  useEffect(() => {
    api.getDisplay().then((d) => setRefresh(d.refresh)).catch(() => {});
  }, [page]);
  const update = useUpdate({ auto: true });
  const release = update.state.status === "available" ? update.state.release : null;

  const meta: Partial<Record<Page, string>> = {
    fan: tm ? String(Math.round((tm.rpm1 + tm.rpm2) / 2)) : undefined,
    power: power ? t(POWER_SHORT[power.mode]) : undefined,
    keyboard: kb ? (kb.brightness > 0 ? t("pctValue", { value: kb.brightness }) : t("fanOff")) : undefined,
    display: refresh ? t("hzValue", { value: refresh }) : undefined,
  };
  const nav = (ids: Page[]): NavItemData[] =>
    PAGES.filter((p) => ids.includes(p.id)).map((p) => ({ id: p.id, title: t(p.label), icon: p.icon, meta: meta[p.id] }));
  const groups: NavGroupData[] = [
    { heading: t("navGroupControl"), items: nav(["overview", "fan", "power"]) },
    { heading: t("navGroupDevice"), items: nav(["keyboard", "display"]) },
  ];
  const current = PAGES.find((p) => p.id === page)!;

  return (
    <div className="flex h-full">
      <SidebarNav
        groups={groups}
        bottomItems={nav(["settings"])}
        activeId={page}
        onSelect={(id) => setPage(id as Page)}
        collapsed={collapsed}
        header={<Brand mode={control.telemetry?.fanMode ?? null} />}
        footer={<DeviceCard telemetry={tm} sys={sys} />}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TitleBar title={t(current.label)} sidebarCollapsed={collapsed} onToggleSidebar={toggleSidebar}>
          {tm && page !== "overview" && (
            <>
              <Chip tone="heat">
                {t("cpu")} {t("tempValue", { value: tm.cpuTemp })}
              </Chip>
              <Chip tone="heat">
                {t("gpu")} {t("tempValue", { value: tm.gpuTemp })}
              </Chip>
              <Chip tone={tm.fanMode === "max" ? "heat" : "fan"}>{t("fanSpeedNow", { value: Math.round((tm.rpm1 + tm.rpm2) / 2) })}</Chip>
            </>
          )}
        </TitleBar>
        <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {(control.needsSetup || control.unsupported || control.status?.keyboardLight || release) && (
            <div className="grid gap-2">
              {control.needsSetup && <SetupNotice />}
              {control.unsupported && <UnsupportedNotice />}
              {control.status?.keyboardLight && <KeyboardLightNotice />}
              {release && <UpdateNotice version={release.version} url={release.url} />}
            </div>
          )}
          <div key={page} className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col animate-in fade-in slide-in-from-bottom-1 duration-200">
            {page === "overview" && <Overview control={control} history={history} onOpen={setPage} />}
            {page === "fan" && <FanPage control={control} history={history} />}
            {page === "power" && <PowerPage />}
            {page === "keyboard" && <KeyboardPage />}
            {page === "display" && <DisplayPage />}
            {page === "settings" && <SettingsPage status={control.status} />}
          </div>
        </main>
      </div>
    </div>
  );
}
