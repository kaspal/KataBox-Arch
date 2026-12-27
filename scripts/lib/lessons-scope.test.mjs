import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { runComesOver, withoutStorms } from "./lessons-scope.mjs";

const LESSONS = path.resolve(import.meta.dirname, "..", "..", "content", "lessons");

test("runs of things that Arch does not have stay in KataBox Mobile", () => {
  assert.equal(runComesOver("break-caching"), false);
  assert.equal(runComesOver("follow-one-request"), false);
  assert.equal(runComesOver("blueprint-chat"), true);
  assert.equal(runComesOver("blueprint-chat", "rush3"), false);
  assert.equal(runComesOver("blueprint-chat", "dead1"), false);
  assert.equal(runComesOver("blueprint-chat", "reconnect3"), true);
  assert.equal(runComesOver("caching", "rush3"), true, "a lesson may name its run as it likes");
});

test("a growing system keeps the states of its sizes and loses those of its storms", () => {
  const scene = { parts: {}, states: { s1: 1, s2: 2, storm1: 3, other: 4 } };
  const sizes = [{ scene: "s1", storm: { rush: { scene: "storm1" }, dead: { scene: "s2" } } }, { scene: "s2" }];
  assert.deepEqual(Object.keys(withoutStorms(scene, sizes).states), ["s1", "s2", "other"]);
});

test("nothing of them is in content/lessons", () => {
  const files = fs.readdirSync(path.join(LESSONS, "runs"));
  assert.deepEqual(files.filter((f) => !runComesOver(f.replace(/\.json$/, ""))), []);
  for (const f of fs.readdirSync(path.join(LESSONS, "blueprints"))) {
    const b = JSON.parse(fs.readFileSync(path.join(LESSONS, "blueprints", f), "utf8")), shown = new Set(b.sizes.map((z) => z.scene));
    assert.deepEqual(b.scene.states.filter((s) => !shown.has(s.id)).map((s) => s.id), [], f);
    assert.ok(b.sizes.every((z) => !("storm" in z)), f);
  }
});
