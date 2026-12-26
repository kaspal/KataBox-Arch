// A part as a small link: drawn, with its name. It opens its Guide page.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import type { ComponentKind } from "@/bindings";
import { PartPicture } from "@/flow/PartPicture";
import { cn } from "@/lib/utils";
import { kindName } from "@/solve/registry";

export function PartLink({ kind, children, className }: { kind: ComponentKind; children?: React.ReactNode; className?: string }) {
  const { t } = useTranslation();
  return (
    <Link to="/guide/$kind" params={{ kind }} className={cn("well inline-flex items-center gap-2 rounded-xl py-1 pr-3.5 pl-1.5 text-sm font-semibold hover:bg-control", className)}>
      <PartPicture kind={kind} w={44} h={36} />
      {kindName(t, kind)}
      {children}
    </Link>
  );
}
