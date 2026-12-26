// A few real lessons and tasks for UI tests, as the backend would hand them over.
import type { Blueprint, Cover, Lesson, LessonIndex, LessonModule, Scene, SceneState, Task } from "@/bindings";
import linkShortener from "../../../../content/lessons/blueprints/link-shortener.json";
import caching from "../../../../content/lessons/lessons/caching.json";
import oneRequest from "../../../../content/lessons/lessons/one-request.json";
import replicas from "../../../../content/lessons/lessons/replicas.json";
import moduleList from "../../../../content/lessons/modules.json";
import cacheStampede from "../../../../content/lessons/tasks/cache-stampede.json";
import morePeople from "../../../../content/lessons/tasks/more-people.json";
import singlePrimary from "../../../../content/lessons/tasks/single-primary.json";
import twoLeeks from "../../../../content/lessons/tasks/two-leeks.json";

const lessons = [oneRequest, caching, replicas] as unknown as Lesson[];
const tasks = [cacheStampede, singlePrimary, twoLeeks, morePeople] as unknown as Task[];
const blueprints = [linkShortener] as unknown as Blueprint[];
const modules = moduleList as LessonModule[];

export const FAKE_INDEX: LessonIndex = {
  modules: modules.map((m) => ({ ...m, lessons: m.lessons.filter((id) => lessons.some((l) => l.id === id)) })).filter((m) => m.lessons.length),
  lessons: lessons.map((l) => ({ id: l.id, module: l.module, title: l.title, line: l.line, chip: l.chip ?? null, minutes: l.minutes, steps: l.steps.length, questions: l.quiz.length, parts: l.links.parts })),
  tasks: tasks.map((t) => ({ id: t.id, kind: t.kind, module: t.module, title: t.title, line: t.line, parts: t.links.parts })),
  blueprints: blueprints.map((b) => ({ id: b.id, title: b.title, line: b.line, parts: b.links.parts })),
};
const cover = (id: string, scene: Scene, state?: string): Cover => ({ id, full: scene.full, state: (scene.states.find((s) => s.id === state) ?? scene.states[0]) as SceneState });

const notFound = (what: string) => Promise.reject({ code: "not_found", message: what });
const find = async <T extends { id: string }>(list: readonly T[], id: string): Promise<T> => structuredClone(list.find((x) => x.id === id)) ?? notFound(id);
export const fakeLesson = (id: string) => find(lessons, id);
export const fakeTask = (id: string) => find(tasks, id);
export const fakeBlueprint = (id: string) => find(blueprints, id);
export async function fakeCovers(list: string): Promise<Cover[]> {
  if (list === "grow") return blueprints.map((b) => cover(b.id, b.scene));
  if (list === "modules") return FAKE_INDEX.modules.map((m) => cover(m.id, lessons.find((l) => l.module === m.id)!.scene));
  const some = tasks.filter((t) => t.kind === list && t.scene);
  return some.length ? some.map((t) => cover(t.id, t.scene!)) : lessons.filter((l) => l.module === list).map((l) => cover(l.id, l.scene, l.sheet.scene));
}
