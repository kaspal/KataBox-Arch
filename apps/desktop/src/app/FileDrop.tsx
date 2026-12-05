// F4 (ADR 0030): drop a .kbarch file anywhere on the window to open it. The window keeps Tauri's
// drag-and-drop off, so library drags stay HTML5 drags inside the page (their own data type, never
// "Files") and a file from the desktop arrives as an HTML5 file: its name and text go to Rust,
// which reads them like a file from disk. The design opens unsaved; Save asks where.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { FileDown } from "lucide-react";
import { useReportError } from "@/app/dialogs";
import { api } from "@/lib/api";
import { useFileActions } from "@/solve/files";
import { useEditor } from "@/solve/store";

/** The largest file the window takes (the same cap as a file from disk). */
export const DROP_MAX_BYTES = 8 * 1024 * 1024;

const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");

export function FileDrop() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const report = useReportError();
  const { confirmReplace } = useFileActions();
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const actions = useRef({ confirmReplace, navigate, report, t });
  actions.current = { confirmReplace, navigate, report, t };

  useEffect(() => {
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current += 1;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    };
    const overFn = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      // Allow the drop (and keep the webview from navigating to the file).
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const file = e.dataTransfer?.files[0];
      if (file) void openFile(file);
    };
    const openFile = async (file: File) => {
      const { confirmReplace, navigate, report } = actions.current;
      try {
        if (file.size > DROP_MAX_BYTES) {
          report({ code: "file_too_large", message: `${file.size} bytes` });
          return;
        }
        if (!/\.kbarch$/i.test(file.name)) {
          report({ code: "invalid_file", message: "only a .kbarch file opens by dropping" });
          return;
        }
        if (!(await confirmReplace())) return;
        const design = await api.openDropped(file.name, await file.text());
        useEditor.getState().loadUnsaved(design);
        if (design.problem_id) void navigate({ to: "/problems/$id", params: { id: design.problem_id } });
        else void navigate({ to: "/sandbox" });
      } catch (err) {
        report(err);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
    };
  }, []);

  if (!over) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/70" data-testid="file-drop">
      <p className="flex items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-card px-6 py-4 text-lg font-semibold" role="status">
        <FileDown aria-hidden className="size-6" />
        {t("files.dropHere")}
      </p>
    </div>
  );
}
