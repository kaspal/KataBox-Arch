import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/App";
import { initI18n } from "@/i18n";
import { applyContrast, applyMotion, applyTheme, initialPrefs } from "@/lib/prefs";
import "@/index.css";

// First paint in the remembered theme and language; user.db confirms them right after.
const initial = initialPrefs();
applyTheme(initial.theme);
applyContrast(initial.contrast);
applyMotion(initial.motion);
initI18n(initial.lang);

// Development builds only: the stores, for the DevTools-driven real-app checks (benchmarks,
// screenshots). Stripped from release builds.
if (import.meta.env.DEV) {
  void Promise.all([import("@/solve/store"), import("@/solve/run/runStore"), import("@/solve/view")]).then(([s, r, v]) => {
    (window as unknown as { __ka: unknown }).__ka = { useEditor: s.useEditor, useRun: r.useRun, useCanvasView: v.useCanvasView };
  });
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
