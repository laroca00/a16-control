import { useEffect, useState } from "react";
import type { Telemetry } from "../api";

// 120 samples at the 1.5 s tick is three minutes.
export const HISTORY = 120;

/** Recent readings, kept by the main window so every page draws the same history. */
export function useHistory(telemetry: Telemetry | null): Telemetry[] {
  const [samples, setSamples] = useState<Telemetry[]>([]);
  useEffect(() => {
    if (telemetry) setSamples((s) => [...s.slice(-(HISTORY - 1)), telemetry]);
  }, [telemetry]);
  return samples;
}
