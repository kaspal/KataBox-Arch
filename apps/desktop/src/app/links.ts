// F6 (ADR 0032): `katabox-arch://problem/<id>` and `katabox-arch://lesson/<id>` open that page.
// Rust reads and checks the link (exactly those two shapes, a slug id); the UI only navigates:
// the link the app started with, once, and each link opened while it runs. An unknown id lands
// on the page's own "not found".
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { AppLink } from "@/bindings";
import { api } from "@/lib/api";

export function useAppLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    const open = (link: AppLink) => {
      if (link.kind === "problem") void navigate({ to: "/problems/$id", params: { id: link.id } });
      else void navigate({ to: "/samples/$id", params: { id: link.id } });
    };
    let off: (() => void) | undefined;
    let live = true;
    void api
      .takeLaunchLink()
      .then((link) => {
        if (live && link) open(link);
      })
      .catch(() => {});
    void api
      .onLink(open)
      .then((f) => {
        if (live) off = f;
        else f();
      })
      .catch(() => {});
    return () => {
      live = false;
      off?.();
    };
  }, [navigate]);
}
