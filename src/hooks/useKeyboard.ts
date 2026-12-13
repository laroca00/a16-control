import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, type KeyboardView } from "../api";

/** The keyboard light, kept in step with the brightness shortcuts. */
export function useKeyboard() {
  const [kb, setKb] = useState<KeyboardView | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .getKeyboard()
      .then((k) => alive && setKb(k))
      .catch(() => {});
    const un = listen<KeyboardView>("keyboard", (e) => setKb(e.payload));
    return () => {
      alive = false;
      void un.then((f) => f());
    };
  }, []);
  return [kb, setKb] as const;
}
