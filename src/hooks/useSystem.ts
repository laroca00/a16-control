import { useEffect, useState } from "react";
import { api, type SystemView } from "../api";

/** Power source and charge; the charge moves slowly, so it is read every 20 s. */
export function useSystem() {
  const [sys, setSys] = useState<SystemView | null>(null);
  useEffect(() => {
    const read = () => void api.getSystem().then(setSys).catch(() => {});
    read();
    const id = window.setInterval(read, 20_000);
    return () => window.clearInterval(id);
  }, []);
  return sys;
}
