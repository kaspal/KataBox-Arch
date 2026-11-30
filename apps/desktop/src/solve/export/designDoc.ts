// N3: a design document from Rust's measured data (`DesignDoc`) in the user's language. The
// Markdown names its pictures as `{{image:diagram}}` and `{{image:iso}}`; Rust writes them next
// to the document and puts their file names in. The print view (PDF) shows the same text with
// the pictures and the N1 chart drawn in place.
import type { TFunction } from "i18next";
import { create } from "zustand";
import { PAPER, toSvgString } from "@katabox/stage";
import type { Design, DesignDoc, DocRisk } from "@/bindings";
import { isoScene } from "@/solve/IsoView";
import { flavourName, kindName, sceneName } from "@/solve/registry";

/** Table cells can't hold a raw `|` or a line break. */
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

export function designDocMarkdown(doc: DesignDoc, t: TFunction, lang: string, opts: { images: boolean } = { images: true }): string {
  const es = lang.startsWith("es");
  const usd = new Intl.NumberFormat(lang, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const pct = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 2 });
  const busy = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 });
  const out: string[] = [];
  out.push(`# ${doc.name || t("designDoc.untitled")}`, "");
  if (doc.problem) out.push(`*${t("designDoc.forProblem", { title: es ? doc.problem.title_es : doc.problem.title })}*`, "");

  if (doc.problem) {
    const n = doc.problem.nfr;
    out.push(`## ${t("designDoc.requirements")}`, "");
    out.push(`| ${t("designDoc.col.goal")} | ${t("designDoc.col.target")} |`, "|---|---|");
    out.push(`| ${t("designDoc.peak")} | ${num.format(n.peak_rps)} ${t("designDoc.perSecond")} |`);
    out.push(`| ${t("designDoc.p95")} | ${num.format(n.p95_ms)} ms |`);
    out.push(`| ${t("designDoc.availability")} | ${pct.format(n.availability)} |`);
    out.push(`| ${t("designDoc.budget")} | ${usd.format(n.budget_usd)} ${t("designDoc.perMonth")} |`, "");
    if (doc.problem.request_types.length) {
      out.push(t("designDoc.traffic"), "");
      for (const r of doc.problem.request_types) out.push(`- ${es ? r.name_es : r.name}: ${busy.format(r.share)}`);
      out.push("");
    }
  }

  out.push(`## ${t("designDoc.design")}`, "");
  if (opts.images) out.push(`![${t("designDoc.diagram2d")}]({{image:diagram}})`, "", `![${t("designDoc.diagramIso")}]({{image:iso}})`, "");
  out.push(t("designDoc.cardsIntro", { run: es ? doc.measured_on_es : doc.measured_on }), "");
  out.push(`| ${t("designDoc.col.card")} | ${t("designDoc.col.product")} | ${t("designDoc.col.instances")} | ${t("designDoc.col.cost")} | ${t("designDoc.col.busy")} |`, "|---|---|---|---|---|");
  for (const c of doc.cards) {
    out.push(`| ${cell(c.label)} | ${cell(`${flavourName(t, c.flavour)} · ${kindName(t, c.kind)}`)} | ${c.instances ?? "–"} | ${usd.format(c.cost_month)} | ${busy.format(c.utilisation)} |`);
  }
  out.push("", t("designDoc.total", { cost: usd.format(doc.cost_month) }), "");

  if (doc.tests.length) {
    out.push(`## ${t("designDoc.results")}`, "");
    out.push(`| ${t("designDoc.col.test")} | ${t("designDoc.col.result")} | p95 | p99 | ${t("designDoc.col.errors")} | ${t("designDoc.col.cost")} |`, "|---|---|---|---|---|---|");
    for (const x of doc.tests) {
      const name = (es ? x.name_es : x.name) + (x.hidden ? ` (${t("designDoc.hidden")})` : "");
      const v = t(`results.verdict.${x.verdict}` as "results.verdict.accepted");
      const m = (v: number | null, f: (n: number) => string) => (v == null ? "–" : f(v));
      out.push(
        `| ${cell(name)} | ${cell(v)} | ${m(x.p95_ms, (n) => `${num.format(n)} ms`)} | ${m(x.p99_ms, (n) => `${num.format(n)} ms`)} | ${m(x.error_rate, (n) => pct.format(n))} | ${m(x.cost_month, (n) => usd.format(n))} |`,
      );
    }
    out.push("");
  }

  out.push(`## ${t("designDoc.tradeoffs")}`, "");
  if (doc.problem) {
    const n = doc.problem.nfr;
    const first = doc.tests[0];
    out.push(`- ${t(doc.cost_month <= n.budget_usd ? "designDoc.underBudget" : "designDoc.overBudget", { cost: usd.format(doc.cost_month), budget: usd.format(n.budget_usd), share: busy.format(doc.cost_month / n.budget_usd) })}`);
    if (first?.p95_ms != null) out.push(`- ${t(first.p95_ms <= n.p95_ms ? "designDoc.underSlo" : "designDoc.overSlo", { p95: num.format(first.p95_ms), limit: num.format(n.p95_ms) })}`);
  } else {
    out.push(`- ${t("designDoc.noProblem", { cost: usd.format(doc.cost_month) })}`);
  }
  const runs = doc.trade_off?.runs ?? [];
  if (runs.length) {
    out.push("", t("designDoc.runsIntro", { n: runs.length }), "");
    out.push(`| ${t("designDoc.col.run")} | ${t("designDoc.col.result")} | ${t("designDoc.col.cost")} | p95 | p99 | ${t("designDoc.col.errors")} |`, "|---|---|---|---|---|---|");
    runs.slice(0, 20).forEach((r, i) => {
      out.push(`| ${runs.length - i} | ${cell(t(`results.verdict.${r.verdict}` as "results.verdict.accepted"))} | ${usd.format(r.cost_usd)} | ${num.format(r.p95_ms)} ms | ${r.p99_ms != null ? `${num.format(r.p99_ms)} ms` : "–"} | ${r.error_rate != null ? pct.format(r.error_rate) : "–"} |`);
    });
    const pts = doc.trade_off?.points;
    if (pts) {
      out.push("", t("designDoc.reference", { cost: usd.format(pts.reference.cost_usd), p95: num.format(pts.reference.p95_ms) }));
      out.push("", t("designDoc.naive", { cost: usd.format(pts.naive.cost_usd), p95: num.format(pts.naive.p95_ms) }));
    }
  }
  out.push("");

  out.push(`## ${t("designDoc.risks")}`, "");
  if (doc.risks.length === 0) out.push(t("designDoc.noRisks"));
  for (const r of doc.risks) out.push(`- ${riskText(r, t, es, busy)}`);
  out.push("", `---`, "", `*${t("designDoc.footer")}*`, "");
  return out.join("\n");
}

function riskText(r: DocRisk, t: TFunction, es: boolean, busy: Intl.NumberFormat): string {
  switch (r.kind) {
    case "failed_test":
      return t("designDoc.risk.failed", { test: es ? r.test_es : r.test, verdict: t(`results.verdict.${r.verdict}` as "results.verdict.accepted") });
    case "hot_spot":
      return t("designDoc.risk.hot", { card: r.card, busy: busy.format(r.utilisation) });
    case "single_point":
      return t("designDoc.risk.single", { card: r.card });
  }
}

/** The design as an isometric scene (Paper theme), as SVG markup sized to its drawing. */
export function isoSvg(design: Design, t: TFunction): string {
  const scene = isoScene(design.nodes, design.edges, {}, false, (n) => sceneName(t, n));
  const body = scene({ theme: PAPER } as never).layers.map(toSvgString).join("");
  // Measure the drawing in a hidden element to size the picture.
  const ns = "http://www.w3.org/2000/svg";
  const probe = document.createElementNS(ns, "svg");
  probe.setAttribute("style", "position:absolute;left:-10000px;top:0;visibility:hidden");
  probe.innerHTML = `<g>${body}</g>`;
  document.body.appendChild(probe);
  let box = { x: 0, y: 0, width: 800, height: 500 };
  try {
    const b = (probe.firstChild as SVGGraphicsElement).getBBox?.();
    if (b && b.width > 0 && b.height > 0) box = { x: b.x, y: b.y, width: b.width, height: b.height };
  } finally {
    probe.remove();
  }
  const pad = 24;
  const vb = `${box.x - pad} ${box.y - pad} ${box.width + 2 * pad} ${box.height + 2 * pad}`;
  return `<svg xmlns="${ns}" viewBox="${vb}" width="${Math.round(box.width + 2 * pad)}" height="${Math.round(box.height + 2 * pad)}"><rect x="${box.x - pad}" y="${box.y - pad}" width="${box.width + 2 * pad}" height="${box.height + 2 * pad}" fill="#fbf8f1"/>${body}</svg>`;
}

/** N3: the design document the print page shows (set just before printing to PDF). */
export const useDesignDocPrint = create<{ doc: DesignDoc | null; diagram: string; iso: string }>(() => ({ doc: null, diagram: "", iso: "" }));
