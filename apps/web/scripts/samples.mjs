// The viewer's gallery (M13.3): every lesson's first design, copied from content/samples at build
// time into src/samples.json (git-ignored). Titles and summaries only; no callouts, no problems.
// sample.toml is read for its header lines and the first `snapshot`, in the house style the
// recorder and `ka-pack sample-format` write.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../content/samples");
const field = (toml, key) => {
  const m = toml.match(new RegExp(`^${key} = (.*)$`, "m"));
  return m ? JSON.parse(m[1]) : null;
};
const out = [];
for (const id of readdirSync(root)) {
  const toml = readFileSync(path.join(root, id, "sample.toml"), "utf8");
  const head = toml.split("[[step]]")[0];
  const snapshot = field(toml, "snapshot");
  out.push({
    id,
    number: Number(head.match(/^number = (\d+)$/m)?.[1] ?? 0),
    title: field(head, "title"),
    title_es: field(head, "title_es"),
    title_pt: field(head, "title_pt"),
    summary: field(head, "summary"),
    summary_es: field(head, "summary_es"),
    summary_pt: field(head, "summary_pt"),
    design: readFileSync(path.join(root, id, snapshot), "utf8"),
  });
}
out.sort((a, b) => a.number - b.number);
writeFileSync(path.resolve(import.meta.dirname, "../src/samples.json"), JSON.stringify(out));
console.log(`${out.length} samples`);
