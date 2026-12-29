import { expect, test } from "vitest";
import { allPicked, orNone, parsePicking, toggled, toggledAll, type Picking } from "@/lib/picking";

const start: Picking = { kind: "album", to: { id: "x", name: "Мой" }, have: ["old"], files: [] };

test("a file is chosen and let go, in the order of choosing", () => {
  const two = toggled(toggled(start, "b"), "a");
  expect(two.files).toEqual(["b", "a"]);
  expect(toggled(two, "b").files).toEqual(["a"]);
});

test("what the album holds already is not chosen again", () => {
  expect(toggled(start, "old").files).toEqual([]);
  expect(toggledAll(start, ["old", "a"]).files).toEqual(["a"]);
});

test("a whole folder is added to what was chosen elsewhere, and taken back alone", () => {
  const all = toggledAll(toggled(start, "elsewhere"), ["a", "b"]);
  expect(all.files).toEqual(["elsewhere", "a", "b"]);
  expect(allPicked(all, ["old", "a", "b"])).toBe(true);
  expect(toggledAll(all, ["a", "b"]).files).toEqual(["elsewhere"]);
});

test("only what is in order is read back", () => {
  expect(parsePicking(JSON.stringify(start))).toEqual(start);
  expect(parsePicking(JSON.stringify({ kind: "playlist", have: [], files: [] }))).not.toBeNull();
  for (const bad of [null, "", "{", "[]", '{"kind":"album"}', '{"kind":"x","have":[],"files":[]}', '{"kind":"album","have":[],"files":[1]}']) {
    expect(parsePicking(bad)).toBeNull();
  }
});

test("choosing ends with the last file let go, unless an album waits", () => {
  const free: Picking = { kind: "album", have: [], files: ["a"] };
  expect(orNone(free)).toBe(free);
  expect(orNone(toggled(free, "a"))).toBeNull();
  expect(orNone(start)).toBe(start);
});
