// The Inspector (right panel): edits what is selected. Card props are generated from the
// registry's PropSpecs (ranges, steps and units come from Rust); a value outside its range
// is shown as an error and never stored. A part starts with how busy it is, its copies and its
// product: what matters most, first.
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import type { TFunction } from "i18next";
import type { CalibrationStatus, Edge, Flavour, Group, Node, Note, PropSpec, PropValue, Protocol, Registry, Scaling } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGuidePage } from "@/lib/queries";
import { useLoadOf } from "@/solve/canvas/loads";
import { categoryName, choiceName, defaultProps, flavourName, kindName, kindSpec, propName, unitName } from "@/solve/registry";
import { BriefPanel } from "@/solve/problem/BriefPanel";
import { useProblemMode } from "@/solve/problem/context";
import { MetricsPanel } from "@/solve/run/MetricsPanel";
import { useRun } from "@/solve/run/runStore";
import { useEditor } from "@/solve/store";
import { BUSY, HOT } from "@/flow/flow";
import { cn } from "@/lib/utils";
import { useTelemetry } from "@/solve/run/telemetry";
import { useGuideLinks } from "@/solve/guideLinks";
import { checkWire, makeWiring } from "@/solve/wiring";

function Field({
  label,
  htmlFor,
  children,
  error,
  tag,
  action,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
  error?: string;
  /** A short marker after the label, e.g. "ballpark" for a calibrated default. */
  tag?: { text: string; title: string };
  /** A small control beside the label (e.g. reset to default). */
  action?: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-semibold">
          {label}
        </label>
        <span className="flex items-center gap-1">
          {action}
          {tag && (
            <span title={tag.title} data-testid="calibration-tag" className="shrink-0 whitespace-nowrap rounded-[7px] bg-control px-1.5 text-[11px] font-medium leading-5 text-muted-foreground">
              {tag.text}
            </span>
          )}
        </span>
      </div>
      {children}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** A text field that commits on blur or Enter. */
function TextField({
  label,
  value,
  max,
  onCommit,
  multiline,
  placeholder,
}: {
  label: string;
  value: string;
  max: number;
  onCommit: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && onCommit(draft);
  return (
    <Field label={label} htmlFor={id}>
      {multiline ? (
        <textarea
          id={id}
          value={draft}
          maxLength={max}
          rows={5}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className="w-full rounded-xl border border-card-line bg-control px-3.5 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : (
        <Input
          id={id}
          value={draft}
          maxLength={max}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
      )}
    </Field>
  );
}

/**
 * One prop. Cards store only the props the user set (`.kbarch` v3): `value` is the card's own
 * value, `fallback` the flavour's default shown when it has none. A set value can be reset.
 */
function PropField({
  spec,
  value,
  fallback,
  onChange,
  onReset,
  slider,
}: {
  spec: PropSpec;
  value: PropValue | undefined;
  fallback: PropValue | undefined;
  onChange: (v: PropValue) => void;
  onReset?: () => void;
  /** Pull it as well as type it (how many copies). */
  slider?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const byDefault = fallback ?? spec.default;
  const current = value ?? byDefault;
  // Plain counts and unitless props show no suffix.
  const unit = spec.unit === "none" || spec.unit === "count" ? "" : unitName(t, spec.unit);
  const label = propName(t, spec.key);
  const tag = spec.calibration ? calibrationTag(t, spec.calibration.status) : undefined;
  const [draft, setDraft] = useState(String(current));
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    setDraft(String(value ?? byDefault));
    setError(undefined);
  }, [value, byDefault]);
  const shown = (v: PropValue) => (typeof v === "string" ? choiceName(t, v) : typeof v === "boolean" ? (v ? t("guide.yes") : t("guide.no")) : String(v));
  const reset =
    value !== undefined && onReset ? (
      <button
        type="button"
        onClick={onReset}
        data-testid="prop-reset"
        title={t("inspector.resetHint", { value: shown(byDefault) })}
        aria-label={t("inspector.reset", { prop: label })}
        className="rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCcw aria-hidden className="size-3" />
      </button>
    ) : undefined;

  const ty = spec.ty;
  if (ty.type === "bool") {
    return (
      <label className="flex items-center justify-between gap-3 py-1 text-sm">
        <span>{label}</span>
        <span className="flex items-center gap-2">
          {reset}
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={current === true} onChange={(e) => onChange(e.target.checked)} />
        </span>
      </label>
    );
  }
  if (ty.type === "binding") {
    // M8: a Third-Party API card names the provider it stands for (a problem's declared one).
    return (
      <Field label={label} htmlFor={id} action={reset}>
        <Input
          id={id}
          value={typeof current === "string" ? current : ""}
          maxLength={40}
          placeholder={t("inspector.bindingHint")}
          onChange={(e) => onChange(e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))}
          className="font-mono"
        />
      </Field>
    );
  }
  if (ty.type === "choice") {
    return (
      <Field label={label} htmlFor={id} action={reset}>
        <Select value={String(current)} onValueChange={(v) => onChange(v)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ty.options.map((o) => (
              <SelectItem key={o} value={o}>
                {choiceName(t, o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }
  const commit = () => {
    const n = Number(draft);
    const whole = ty.type === "int";
    if (draft.trim() === "" || !Number.isFinite(n) || n < ty.min || n > ty.max || (whole && !Number.isInteger(n))) {
      setError(t(whole ? "inspector.rangeInt" : "inspector.range", { min: ty.min, max: ty.max }));
      return;
    }
    setError(undefined);
    if (n !== current) onChange(n);
  };
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id} error={error} tag={tag} action={reset}>
      <Input
        id={id}
        type="number"
        inputMode={ty.type === "int" ? "numeric" : "decimal"}
        min={ty.min}
        max={ty.max}
        step={ty.step}
        value={draft}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="font-mono"
      />
      {slider && typeof current === "number" && ty.type === "int" && <CopiesSlider value={current} min={ty.min} max={ty.max} onChange={onChange} />}
    </Field>
  );
}

/** Up to sixteen copies by hand (or as many as there are); any other number is typed. */
function CopiesSlider({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const { t } = useTranslation();
  const beginDrag = useEditor((s) => s.beginDrag), endDrag = useEditor((s) => s.endDrag);
  // One pull is one undo step, and its end does not move under the pointer.
  const [end, setEnd] = useState(() => Math.min(max, Math.max(16, value)));
  useEffect(() => {
    if (!useEditor.getState().dragging) setEnd(Math.min(max, Math.max(16, value)));
  }, [value, max]);
  return (
    <input
      type="range"
      min={min}
      max={end}
      step={1}
      value={value}
      aria-label={t("inspector.copies")}
      className="h-9 w-full accent-[var(--primary)]"
      onPointerDown={beginDrag}
      onPointerUp={() => endDrag()}
      onPointerCancel={() => endDrag()}
      onChange={(e) => onChange(Number(e.target.value))}
      data-testid="copies-slider"
    />
  );
}

/** H2: a value the problem fixes (a hosted model's account limit): shown, not editable. */
function PinnedField({ spec, value }: { spec: PropSpec; value: number }) {
  const { t } = useTranslation();
  const id = useId();
  const unit = spec.unit === "none" || spec.unit === "count" ? "" : unitName(t, spec.unit);
  const label = propName(t, spec.key);
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id} tag={{ text: t("inspector.pinned"), title: t("inspector.pinnedHint") }}>
      <Input id={id} type="number" value={value} readOnly disabled aria-readonly data-testid="prop-pinned" className="bg-muted font-mono" />
    </Field>
  );
}

function calibrationTag(t: TFunction, status: CalibrationStatus): { text: string; title: string } {
  switch (status) {
    case "cited":
      return { text: t("inspector.cited"), title: t("inspector.citedHint") };
    case "model":
      return { text: t("inspector.model"), title: t("inspector.modelHint") };
    case "rule_of_thumb":
      return { text: t("inspector.ruleOfThumb"), title: t("inspector.ruleOfThumbHint") };
    default:
      return { text: t("inspector.ballpark"), title: t("inspector.ballparkHint") };
  }
}

function RemoveButton({ ids, className }: { ids: string[]; className?: string }) {
  const { t } = useTranslation();
  const removeItems = useEditor((s) => s.removeItems);
  return (
    <Button variant="secondary" className={cn("text-destructive hover:text-destructive", className)} onClick={() => removeItems(ids)}>
      {t("inspector.remove")}
    </Button>
  );
}

function Head({ small, name }: { small?: string; name: string }) {
  return (
    <div className="min-w-0">
      {small && <p className="truncate text-[13px] text-muted-foreground">{small}</p>}
      <h2 className="text-xl leading-tight [overflow-wrap:anywhere]">{name}</h2>
    </div>
  );
}

/** How busy the part is: in the run while there is one, else on a normal day (the quiet check). */
function BusyBar({ id }: { id: string }) {
  const { t } = useTranslation();
  const load = useLoadOf(id), running = useTelemetry((s) => s.byId[id] !== undefined);
  if (!load) return null;
  const tone = load.down || load.util >= HOT * 100 ? "var(--fam-red-mark)" : load.util >= BUSY * 100 ? "var(--fam-orange-mark)" : "var(--fam-green-mark)";
  return (
    <div data-testid="inspector-busy">
      <div className="mb-1.5 flex justify-between gap-3">
        <span className="text-muted-foreground">{t(running ? "quiet.busyRun" : "quiet.busy")}</span>
        <span className="font-mono font-bold">{load.down ? t("flow.down") : `${load.util}%`}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-control" aria-hidden>
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${load.down ? 0 : Math.min(100, load.util)}%`, background: tone }} />
      </div>
    </div>
  );
}

/** What the part is, in one sentence of the Guide. */
function About({ kind }: { kind: Node["kind"] }) {
  const { i18n } = useTranslation();
  const entry = useGuidePage(kind).data?.entry;
  if (!entry) return null;
  return <p className="well rounded-2xl px-4 py-3.5 leading-normal text-muted-foreground">{i18n.language.startsWith("es") ? entry.one_liner_es : entry.one_liner}</p>;
}

/** Few products: all in view. Many: a list. */
const CHIPS = 6;
const COPIES = ["instances", "shards", "nodes"];

function NodeInspector({ registry, node }: { registry: Registry; node: Node }) {
  const { t } = useTranslation();
  const spec = kindSpec(registry, node.kind);
  const updateNode = useEditor((s) => s.updateNode);
  const setProp = useEditor((s) => s.setProp);
  const resetProp = useEditor((s) => s.resetProp);
  const setFlavour = useEditor((s) => s.setFlavour);
  const flavourId = useId();
  const defaults = defaultProps(spec, node.flavour);
  // H2: a problem pins its hosted models' account limits (the tier its statement names).
  const problem = useProblemMode();
  const limits = node.kind === "infer" ? problem?.brief.model_limits.find((l) => l.flavour === node.flavour) : undefined;
  const pinned = (key: string): number | null | undefined => (key === "rpm" ? limits?.rpm : key === "tpm" ? limits?.tpm : undefined);
  // F5: props that mean nothing for this flavour (a hosted model's GPU instances) are hidden.
  const hidden = spec.flavours.find((f) => f.flavour === node.flavour)?.hidden_props ?? [];
  const guideLinks = useGuideLinks();
  const props = spec.props.filter((p) => !hidden.includes(p.key));
  const copies = COPIES.map((k) => props.find((p) => p.key === k && p.ty.type === "int" && pinned(k) == null)).find(Boolean);
  const field = (p: PropSpec, slider = false) => {
    const fixed = pinned(p.key);
    return fixed != null ? (
      <PinnedField key={p.key} spec={p} value={fixed} />
    ) : (
      <PropField key={p.key} spec={p} value={node.props[p.key]} fallback={defaults[p.key]} onChange={(v) => setProp(node.id, p.key, v)} onReset={() => resetProp(node.id, p.key)} slider={slider} />
    );
  };
  const rest = props.filter((p) => p !== copies);
  return (
    <div className="flex min-h-full flex-col gap-5" data-testid="inspector-node">
      <Head small={node.label.trim() ? kindName(t, node.kind) : categoryName(t, spec.category)} name={node.label.trim() || kindName(t, node.kind)} />
      <BusyBar id={node.id} />
      {copies && field(copies, true)}
      {spec.flavours.length <= CHIPS ? (
        <div role="radiogroup" aria-labelledby={flavourId}>
          <span id={flavourId} className="mb-2 block text-[13px] font-semibold">
            {t("inspector.product")}
          </span>
          <div className="flex flex-wrap gap-2">
            {spec.flavours.map((f) => (
              <button
                key={f.flavour}
                type="button"
                role="radio"
                aria-checked={f.flavour === node.flavour}
                onClick={() => setFlavour(registry, node.id, f.flavour)}
                className="h-10 rounded-[13px] border border-transparent bg-control px-3.5 text-sm font-semibold hover:bg-control-hover aria-checked:border-card-line aria-checked:bg-nav-on aria-checked:text-nav-on-ink"
              >
                {flavourName(t, f.flavour)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Field label={t("inspector.product")} htmlFor={flavourId}>
          <Select value={node.flavour} onValueChange={(f) => setFlavour(registry, node.id, f as Node["flavour"])}>
            <SelectTrigger id={flavourId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {spec.flavours.map((f) => (
                <SelectItem key={f.flavour} value={f.flavour}>
                  {flavourName(t, f.flavour)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <TextField
        label={t("inspector.label")}
        value={node.label}
        max={registry.limits.max_label}
        placeholder={flavourName(t, node.flavour)}
        onCommit={(label) => updateNode(node.id, { label })}
      />
      <About kind={node.kind} />
      {rest.length > 0 && (
        <div className="space-y-3.5">
          <h3 className="text-base">{t("inspector.props")}</h3>
          {rest.map((p) => field(p))}
          {spec.props.some((p) => p.calibration) && <p className="text-xs text-muted-foreground">{t("inspector.calibrationNote")}</p>}
        </div>
      )}
      <div className="sticky -bottom-5 mt-auto flex gap-2.5 bg-card py-5">
        {guideLinks && (
          <Button asChild variant="secondary" className="flex-1">
            <Link to="/guide/$kind" params={{ kind: node.kind }} search={{ section: "sim" }}>
              {t("inspector.readMore")}
            </Link>
          </Button>
        )}
        <RemoveButton ids={[node.id]} className={guideLinks ? undefined : "flex-1"} />
      </div>
    </div>
  );
}

function GroupInspector({ registry, group }: { registry: Registry; group: Group }) {
  const { t } = useTranslation();
  const updateGroup = useEditor((s) => s.updateGroup);
  return (
    <div className="space-y-5" data-testid="inspector-zone">
      <Head small={group.label.trim() ? t(`canvas.zone.${group.kind}`) : undefined} name={group.label.trim() || t(`canvas.zone.${group.kind}`)} />
      <TextField
        label={t("inspector.label")}
        value={group.label}
        max={registry.limits.max_label}
        onCommit={(label) => updateGroup(group.id, { label })}
      />
      {group.scaling ? (
        <ScalingFields registry={registry} group={group} scaling={group.scaling} />
      ) : (
        <p className="text-xs text-muted-foreground">{t("inspector.zoneHint")}</p>
      )}
      {group.kind !== "autoscale" && <ZoneSettings registry={registry} group={group} />}
      <RemoveButton ids={[group.id]} />
    </div>
  );
}

/** M8 (.kbarch v4): a Region's residency tag, and a Region or AZ's service mesh. */
function ZoneSettings({ registry, group }: { registry: Registry; group: Group }) {
  const { t } = useTranslation();
  const updateGroup = useEditor((s) => s.updateGroup);
  const meshId = useId();
  const mesh = group.mesh ?? null;
  return (
    <div className="space-y-3.5" data-testid="zone-settings">
      {group.kind === "region" && (
        <TextField
          label={t("inspector.regionTag")}
          value={group.region_tag ?? ""}
          max={8}
          onCommit={(v) => {
            const tag = v.trim().toLowerCase().replace(/[^a-z]/g, "");
            updateGroup(group.id, { region_tag: tag.length >= 2 ? tag : null });
          }}
        />
      )}
      <Field label={t("inspector.mesh")} htmlFor={meshId}>
        <Select
          value={mesh?.flavour ?? "none"}
          onValueChange={(f) => updateGroup(group.id, { mesh: f === "none" ? null : { flavour: f as "istio" | "linkerd", props: mesh?.props ?? {} } })}
        >
          <SelectTrigger id={meshId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["none", "istio", "linkerd"] as const).map((f) => (
              <SelectItem key={f} value={f}>
                {t(`inspector.meshFlavour.${f}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {mesh &&
        registry.mesh_props.map((spec) => (
          <PropField
            key={spec.key}
            spec={spec}
            value={mesh.props[spec.key]}
            fallback={spec.default}
            onChange={(v) => updateGroup(group.id, { mesh: { ...mesh, props: { ...mesh.props, [spec.key]: v } } })}
          />
        ))}
    </div>
  );
}

/** An autoscaling wrapper's policy: the Autoscaling kind's flavour and props. */
function ScalingFields({ registry, group, scaling }: { registry: Registry; group: Group; scaling: Scaling }) {
  const { t } = useTranslation();
  const updateScaling = useEditor((s) => s.updateScaling);
  const spec = kindSpec(registry, "autoscale");
  const flavourId = useId();
  const defaults = defaultProps(spec, scaling.flavour);
  return (
    <div className="space-y-3.5">
      <h3 className="text-base">{t("inspector.scaling")}</h3>
      <Field label={t("inspector.flavour")} htmlFor={flavourId}>
        <Select value={scaling.flavour} onValueChange={(f) => updateScaling(group.id, { ...scaling, flavour: f as Flavour })}>
          <SelectTrigger id={flavourId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {spec.flavours.map((f) => (
              <SelectItem key={f.flavour} value={f.flavour}>
                {flavourName(t, f.flavour)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {spec.props.map((p) => (
        <PropField
          key={p.key}
          spec={p}
          value={scaling.props[p.key]}
          fallback={defaults[p.key]}
          onChange={(v) => updateScaling(group.id, { ...scaling, props: { ...scaling.props, [p.key]: v } })}
          onReset={() => {
            const props = { ...scaling.props };
            delete props[p.key];
            updateScaling(group.id, { ...scaling, props });
          }}
        />
      ))}
      <p className="text-xs text-muted-foreground">{t("inspector.autoscaleHint")}</p>
    </div>
  );
}

function NoteInspector({ registry, note }: { registry: Registry; note: Note }) {
  const { t } = useTranslation();
  const updateNote = useEditor((s) => s.updateNote);
  return (
    <div className="space-y-4" data-testid="inspector-note">
      <TextField
        label={t("canvas.noteText")}
        value={note.text}
        max={registry.limits.max_note}
        multiline
        onCommit={(text) => updateNote(note.id, { text })}
      />
      <RemoveButton ids={[note.id]} />
    </div>
  );
}

function EdgeInspector({ registry, edge }: { registry: Registry; edge: Edge }) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const setEdgeProtocol = useEditor((s) => s.setEdgeProtocol);
  const id = useId();
  const from = doc.nodes.find((n) => n.id === edge.from);
  const to = doc.nodes.find((n) => n.id === edge.to);
  const wiring = makeWiring(registry);
  const others = doc.edges.filter((e) => e.id !== edge.id);
  const check = checkWire(wiring, doc.nodes, others, edge.from, edge.to);
  const options: Protocol[] = check.ok ? check.protocols : [edge.protocol];
  const name = (n?: Node) => (n ? n.label.trim() || flavourName(t, n.flavour) : "?");
  return (
    <div className="space-y-4" data-testid="inspector-edge">
      <Head small={t(`protocol.${edge.protocol}`)} name={`${name(from)} → ${name(to)}`} />
      <Field label={t("inspector.protocol")} htmlFor={id}>
        <Select
          value={edge.protocol}
          onValueChange={(p) => setEdgeProtocol(edge.id, p as Protocol)}
        >
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((p) => (
              <SelectItem key={p} value={p}>
                {t(`protocol.${p}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <RemoveButton ids={[edge.id]} />
    </div>
  );
}

function DesignSummary({ registry }: { registry: Registry }) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const path = useEditor((s) => s.path);
  const problem = useProblemMode();
  const rename = useEditor((s) => s.rename);
  return (
    <div className="space-y-4" data-testid="inspector-design">
      <TextField label={t("inspector.designName")} value={doc.name} max={registry.limits.max_label} onCommit={rename} />
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t("inspector.count.nodes")}</dt>
        <dd className="text-right font-mono">{doc.nodes.length}</dd>
        <dt className="text-muted-foreground">{t("inspector.count.edges")}</dt>
        <dd className="text-right font-mono">{doc.edges.length}</dd>
        <dt className="text-muted-foreground">{t("inspector.count.zones")}</dt>
        <dd className="text-right font-mono">{doc.groups.length}</dd>
        <dt className="text-muted-foreground">{t("inspector.count.notes")}</dt>
        <dd className="text-right font-mono">{doc.notes.length}</dd>
      </dl>
      {(path || !problem) && <p className="break-all text-xs text-muted-foreground">{path ?? t("inspector.notSaved")}</p>}
      <p className="text-xs text-muted-foreground">{t("inspector.nothingSelected")}</p>
    </div>
  );
}

export function InspectorPanel({ registry }: { registry: Registry }) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const problem = useProblemMode();
  const [tab, setTab] = useState<"brief" | "inspect" | "metrics">(problem ? "brief" : "inspect");
  // A run that starts from idle brings its metrics forward; selecting a card brings the
  // inspector back.
  useEffect(
    () =>
      useRun.subscribe((s, prev) => {
        if (s.status === "starting" && (prev.status === "idle" || prev.status === "finished")) setTab("metrics");
      }),
    [],
  );
  useEffect(() => {
    if (selection.length > 0) setTab("inspect");
  }, [selection]);
  let body: React.ReactNode;
  if (selection.length > 1) {
    body = (
      <div className="space-y-4" data-testid="inspector-multi">
        <p className="text-sm">{t("inspector.many", { count: selection.length })}</p>
        <RemoveButton ids={selection} />
      </div>
    );
  } else if (selection.length === 1) {
    const id = selection[0];
    const node = doc.nodes.find((n) => n.id === id);
    const group = doc.groups.find((g) => g.id === id);
    const note = doc.notes.find((n) => n.id === id);
    const edge = doc.edges.find((e) => e.id === id);
    body = node ? (
      <NodeInspector key={node.id} registry={registry} node={node} />
    ) : group ? (
      <GroupInspector key={group.id} registry={registry} group={group} />
    ) : note ? (
      <NoteInspector key={note.id} registry={registry} note={note} />
    ) : edge ? (
      <EdgeInspector key={edge.id} registry={registry} edge={edge} />
    ) : (
      <DesignSummary registry={registry} />
    );
  } else {
    body = <DesignSummary registry={registry} />;
  }
  const tabClass = "h-9 rounded-[11px] shrink-0 px-1.5 text-[12.5px] @[15rem]:px-2 @[15rem]:text-[13px] font-semibold @[17.5rem]:px-2.5 @[19rem]:px-3.5 @[19rem]:text-sm text-muted-foreground hover:text-foreground aria-selected:bg-control aria-selected:text-foreground";
  const tabs = (problem ? ["brief", "inspect", "metrics"] : ["inspect", "metrics"]) as (typeof tab)[];
  const words = { brief: t("inspector.brief"), inspect: t("inspector.title"), metrics: t("inspector.metrics") };
  return (
    <aside aria-label={t("inspector.title")} className="panel flex h-full min-h-0 flex-col overflow-hidden rounded-3xl" data-testid="inspector">
      <div
        className="@container flex gap-0.5 px-3 @[17.5rem]:gap-1 @[17.5rem]:px-4 pt-3.5"
        role="tablist"
        aria-label={t("inspector.tabs")}
        onKeyDown={(e) => {
          // The ARIA tabs pattern: arrows (and Home/End) move between tabs.
          const i = tabs.indexOf(tab);
          const next =
            e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : null;
          if (!next) return;
          e.preventDefault();
          setTab(next);
          document.getElementById(`tab-${next}`)?.focus();
        }}
      >
        {tabs.map((id) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} tabIndex={tab === id ? 0 : -1} aria-selected={tab === id} aria-controls="tabpanel-side" className={tabClass} onClick={() => setTab(id)}>
            {words[id]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-5 text-sm break-words" role="tabpanel" id="tabpanel-side" aria-labelledby={`tab-${tab}`}>
        {tab === "brief" && problem ? <BriefPanel brief={problem.brief} /> : tab === "metrics" ? <MetricsPanel /> : body}
      </div>
    </aside>
  );
}
