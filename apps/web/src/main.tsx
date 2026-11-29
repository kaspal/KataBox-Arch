// The web viewer (M13): load the simulator (wasm), then the desktop's i18n, theme and the viewer.
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initI18n } from "@/i18n";
import { PrefsProvider, applyTheme, initialPrefs } from "@/lib/prefs";
import init from "@web/wasm/ka_web";
import { ViewerApp } from "@web/ViewerApp";
import "@web/web.css";

const initial = initialPrefs();
applyTheme(initial.theme);
initI18n(initial.lang);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

void init().then(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <PrefsProvider>
          <TooltipProvider delayDuration={400}>
            <ViewerApp />
          </TooltipProvider>
        </PrefsProvider>
      </QueryClientProvider>
    </React.StrictMode>,
  );
});
