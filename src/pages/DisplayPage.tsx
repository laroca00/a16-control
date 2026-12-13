import { useEffect, useState } from "react";
import { api, type DisplayView } from "@/api";
import { Cpu, Monitor, Sun } from "lucide-react";
import { Figure, Meter, Panel } from "@/components/dash";
import { GpuModeSection, useHardware } from "@/components/HardwareSections";
import { Button } from "@/components/ui/button";
import { Section, Sections } from "@/components/ui/section";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import { useT } from "@/i18n";

export function DisplayPage() {
  const t = useT();
  const [d, setD] = useState<DisplayView | null>(null);
  // Brightness writes go through WMI one by one; send only where the drag ends.
  const [draft, setDraft] = useState<number | null>(null);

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

  const { hw } = useHardware();
  const bright = draft ?? d?.brightness ?? null;
  const topRate = d && d.rates.length ? Math.max(...d.rates) : null;

  const run = (p: Promise<DisplayView>) => p.then(setD).catch(() => {});

  const commitBrightness = () => {
    if (draft == null) return;
    const value = draft;
    setDraft(null);
    setD((v) => (v ? { ...v, brightness: value } : v));
    run(api.setBrightness(value));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-3" aria-hidden="true">
        <Panel icon={Sun} title={t("dispBrightness")}>
          <Figure value={bright ?? "–"} unit="%" />
          <Meter value={bright} max={100} tone="primary" label={t("dispBrightness")} />
        </Panel>
        <Panel icon={Monitor} title={t("dispRefresh")}>
          <Figure value={d?.refresh ?? "–"} unit="Hz" />
          <Meter value={d?.refresh ?? null} max={topRate ?? 1} tone="fan" label={t("dispRefresh")} />
        </Panel>
        <Panel icon={Cpu} title={t("gpuModeTitle")}>
          <Figure value={hw?.gpuActive ? t(hw.gpuActive === "discrete" ? "gpuDiscrete" : "gpuHybrid") : "–"} className="font-sans text-xl" />
          <span className="text-xs text-muted-foreground">{hw?.gpuMode && hw.gpuMode !== hw.gpuActive ? t("gpuRestartNeeded") : " "}</span>
        </Panel>
      </div>
    <Sections>
      <Section title={t("dispBrightness")}>
        <Slider
          label={t("dispBrightness")}
          hideLabel
          min={5}
          max={100}
          step={5}
          value={draft ?? d?.brightness ?? 50}
          output={`${draft ?? d?.brightness ?? "–"}%`}
          disabled={d?.brightness == null}
          onChange={setDraft}
          onCommit={commitBrightness}
        />
      </Section>

      {d && d.rates.length > 1 && (
        <Section title={t("dispRefresh")} titleId="refresh-title">
          <Segmented
            aria-labelledby="refresh-title"
            options={d.rates.map((hz) => ({ value: hz, label: t("hzValue", { value: hz }) }))}
            value={d.refresh}
            onChange={(hz) => run(api.setRefreshRate(hz))}
          />
        </Section>
      )}

      <GpuModeSection />

      <Section title={t("dispBlank")} description={t("dispOffHint")}>
        <Button variant="secondary" onClick={() => void api.screenOff()}>
          {t("dispOff")}
        </Button>
      </Section>
    </Sections>
    </div>
  );
}
