// What an address without a page shows, and a page that failed: plain words and a way on.
import { useTranslation } from "react-i18next";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PartPicture } from "@/flow/PartPicture";

function Message({ title, body, detail, children, testId }: { title: string; body: string; detail?: string; children: React.ReactNode; testId: string }) {
  return (
    <div className="grid h-full place-items-center p-8" data-testid={testId}>
      <section className="panel flex w-full max-w-xl flex-col items-center gap-3 px-8 py-12 text-center">
        <PartPicture kind="infer" w={120} h={96} />
        <h1 className="text-2xl font-[750]">{title}</h1>
        <p className="max-w-md text-muted-foreground">{body}</p>
        {detail && <pre className="well max-h-40 w-full overflow-auto rounded-xl px-3.5 py-2.5 text-left font-mono text-xs whitespace-pre-wrap">{detail}</pre>}
        <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>
      </section>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <Message title={t("lost.title")} body={t("lost.body")} testId="not-found">
      <Button size="lg" asChild>
        <Link to="/">{t("lost.home")}</Link>
      </Button>
    </Message>
  );
}

export function Broken({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation(), router = useRouter();
  return (
    <Message title={t("lost.brokeTitle")} body={t("lost.brokeBody")} detail={error instanceof Error ? error.message : String(error)} testId="page-broken">
      <Button
        size="lg"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        {t("lost.again")}
      </Button>
      <Button size="lg" variant="secondary" asChild>
        <Link to="/">{t("lost.home")}</Link>
      </Button>
    </Message>
  );
}
