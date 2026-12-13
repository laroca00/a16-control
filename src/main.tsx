import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

// In a plain browser during `pnpm dev`, stand in for the backend. Nothing
// reads the Tauri runtime before the first render, so this can load late.
if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  await import("./dev/mockTauri");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
