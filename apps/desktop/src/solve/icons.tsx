import { lookOf, type Family } from "@katabox/stage";
import { cn } from "@/lib/utils";
import { GLYPHS } from "@/solve/glyphs";

/** D3 colour roles by library category (a kind's own look wins: cache is yellow). */
const CATEGORY_FAMILY: Record<string, Family> = { edge: "orange", compute: "blue", data: "violet", async: "green", ops: "sand" };

export function familyOf(kind: string | undefined, category: string): Family {
  return kind ? lookOf(kind).family : (CATEGORY_FAMILY[category] ?? "sand");
}

/** A component glyph (decorative: always shown next to its name). */
export function Glyph({ icon, className }: { icon: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      // Static, bundled markup from GLYPHS (never user data).
      dangerouslySetInnerHTML={{ __html: GLYPHS[icon] ?? "" }}
    />
  );
}

/** The family tile holding a glyph (stage language, A5): the family's top-to-base gradient,
 * an ink outline, and the glyph in the colour that reads on that family (`--on-fam`). */
export function GlyphTile({ icon, category, kind, className }: { icon: string; category: string; kind?: string; className?: string }) {
  const fam = familyOf(kind, category);
  return (
    <span
      className={cn("flex size-7 shrink-0 items-center justify-center rounded-[9px] border-[1.5px] border-ol", className)}
      style={{
        background: `linear-gradient(var(--fam-${fam}-top), var(--fam-${fam}-base))`,
        color: "var(--on-fam)",
      }}
      data-family={fam}
      aria-hidden
    >
      <Glyph icon={icon} />
    </span>
  );
}
