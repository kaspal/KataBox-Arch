// Over the canvas while it replays a judged test: which test this is, and how it ended.
import { useTranslation } from "react-i18next";
import { useTestName, type Results } from "@/solve/problem/context";
import { brokenLimits } from "@/solve/problem/verdictWords";
import { sceneName } from "@/solve/registry";
import { useEditor } from "@/solve/store";

export function ReplayCard({ results }: { results: Results }) {
  const { t, i18n } = useTranslation();
  const testName = useTestName(), nodes = useEditor((s) => s.doc.nodes);
  const test = results.result.judgement.tests.find((x) => x.id === results.playing);
  if (!test) return null;
  const b = test.bottleneck, part = b && nodes.find((n) => n.id === b.node);
  const why = test.verdict === "accepted" ? t("results.kept") : part ? t(`results.bottleneck.${b.reason}`, { name: sceneName(t, part), at: b.from_s }) : brokenLimits(t, i18n.language, test)[0];
  return (
    <div className="max-w-md rounded-2xl border border-card-line bg-card px-5 py-3.5 shadow-card" data-testid="replay-card">
      <p className="text-[13px] text-muted-foreground">{t("results.replayOf")}</p>
      <p className="text-lg leading-snug font-bold">{testName(test)}</p>
      {why && <p className="mt-0.5 leading-snug">{why}</p>}
    </div>
  );
}
