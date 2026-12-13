// Dev only: lets `pnpm dev` render in a plain browser with made-up readings.
// main.tsx loads it when the Tauri runtime is missing; builds leave it out.
const params = new URLSearchParams(location.search);
const label = params.get("window") ?? "main";

let tick = 0;
const telemetry = () => {
  tick++;
  const w = Math.sin(tick / 6);
  return {
    rpm1: Math.round(4300 + 500 * w),
    rpm2: Math.round(4700 + 450 * w),
    cpuTemp: Math.round(71 + 8 * w),
    gpuTemp: Math.round(62 + 5 * Math.cos(tick / 5)),
    cpuDuty: 58,
    gpuDuty: 61,
    fanMode: "auto",
  };
};

const hardware = {
  supported: true,
  chargeLimit: 80,
  toggles: { winLock: false, touchpad: true, powerLed: true, batteryLed: true, bootAnimation: true },
  winLockInGames: true,
  gpuMode: "hybrid",
  gpuActive: "hybrid",
  battery: { design: 76088, full: 70120, cycles: 41 },
};

const responses: Record<string, unknown> = {
  get_setup_status: { elevated: true, task: true, wmiSet: true, wmiGet: true, getClass: true, wmiFeatures: true, keyboardLight: false },
  get_config: { lang: params.get("lang") ?? "tr" },
  get_power: {
    mode: "auto",
    profile: "balancedAc",
    reason: "autoAc",
    limits: { fppt: 80000, sppt: 65000, spl: 45000 },
    options: { autoGame: true, acdcSwitch: true },
    lastError: null,
  },
  get_hardware: hardware,
  get_display: { brightness: 70, refresh: 165, rates: [60, 165], screenOff: false },
  get_keyboard: { rgb: [214, 180, 106], brightness: 60, rainbow: false, presets: [{ name: "white", rgb: [255, 255, 255] }, { name: "red", rgb: [255, 0, 0] }] },
  get_system: { onAc: true, batteryPct: 84 },
  get_f7_fan: false,
  get_gpu: { state: "d3", igpuOnBattery: true, autoReset: false },
  get_afterburner: { installed: false, options: { enabled: false, ocProfile: 1, stockProfile: 2 } },
  get_battery: { watching: false, progress: 0, summary: null, ecoEnabled: false, targets: [] },
  get_alerts: { enabled: true, temp: 90, maxFan: true },
  get_fan_curve: { quietBelow: 55, maxFrom: 80 },
  get_osd: { kind: params.get("kind") ?? "fan", title: "Max Fan", value: "Açık", level: null, active: true, seq: 1 },
};

const listeners = new Map<string, number[]>();
let nextId = 1;

(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
  metadata: { currentWindow: { label }, currentWebview: { windowLabel: label, label } },
  transformCallback: (cb: (x: unknown) => void) => {
    const id = nextId++;
    (window as unknown as Record<string, unknown>)[`_${id}`] = cb;
    return id;
  },
  invoke: async (cmd: string, args: Record<string, unknown> = {}) => {
    if (cmd === "plugin:event|listen") {
      const ids = listeners.get(args.event as string) ?? [];
      ids.push(args.handler as number);
      listeners.set(args.event as string, ids);
      return args.handler;
    }
    if (cmd.startsWith("plugin:")) return null;
    if (cmd === "get_telemetry") return telemetry();
    if (cmd in responses) return responses[cmd];
    return null;
  },
};

// Telemetry every 1.5 s, like the backend.
setInterval(() => {
  for (const id of listeners.get("telemetry") ?? []) {
    const cb = (window as unknown as Record<string, (x: unknown) => void>)[`_${id}`];
    cb?.({ event: "telemetry", id: 0, payload: telemetry() });
  }
}, 1500);
export {};

// ?page=Fan opens that sidebar entry, for screenshots.
const page = params.get("page");
if (page) {
  setTimeout(() => {
    const nav = [...document.querySelectorAll("aside button")].find((b) => b.textContent?.trim().startsWith(page));
    (nav as HTMLButtonElement | undefined)?.click();
  }, 400);
}
