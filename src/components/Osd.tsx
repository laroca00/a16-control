import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Fan, Keyboard, Zap } from "lucide-react";
import { api, type Osd as OsdData } from "@/api";
import { cn } from "@/lib/utils";

const ICONS = { fan: Fan, power: Zap, keyboard: Keyboard } as const;

/**
 * The card a shortcut raises at the top of the screen. The window ignores
 * the mouse and never takes focus; the backend shows, hides and closes it.
 */
export function Osd() {
  const [osd, setOsd] = useState<OsdData | null>(null);
  const [leaving, setLeaving] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    document.body.classList.add("panel-window");
    // The first card was sent before this window could listen.
    const show = (o: OsdData) => {
      if (o.seq < seq.current) return;
      seq.current = o.seq;
      setLeaving(false);
      setOsd(o);
    };
    api.getOsd().then((o) => o && show(o)).catch(() => {});
    const shown = listen<OsdData>("osd", (e) => show(e.payload));
    const hidden = listen<number>("osd-hide", (e) => e.payload === seq.current && setLeaving(true));
    return () => {
      void shown.then((f) => f());
      void hidden.then((f) => f());
    };
  }, []);

  if (!osd) return null;
  const Icon = ICONS[osd.kind];
  // Bole keeps its one meaning: Max Fan holding the fans at full speed.
  const tone = osd.active ? (osd.kind === "fan" ? "osd--hot" : "osd--on") : "";

  return (
    <div className="grid h-full place-items-start justify-center pt-1">
      <div key={osd.seq} className={cn("osd", tone, leaving && "osd--leaving")} role="status" aria-live="polite">
        <span className="osd__icon">
          <Icon strokeWidth={1.75} aria-hidden="true" className={cn(osd.kind === "fan" && osd.active && "osd__spin")} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{osd.title}</span>
          <span className="truncate text-lg leading-6 font-medium">{osd.value}</span>
        </span>
        {osd.level != null ? (
          <span className="osd__level" aria-hidden="true">
            <span style={{ width: `${osd.level}%` }} />
          </span>
        ) : (
          <span className="osd__dot" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
