import { beforeEach, expect, it, vi } from "vitest";
import { changeView, setUsualView, usualView, VIEW_SCRIPT } from "@/lib/view";

const store = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};
/** Opens a page anew and says what it shows. */
function open(): Record<string, string> {
  const dataset = {};
  vi.stubGlobal("document", { documentElement: { dataset } });
  new Function(VIEW_SCRIPT)();
  return dataset;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", store());
  vi.stubGlobal("sessionStorage", store());
  open();
});

it("starts with the usual from the settings", () => {
  expect(open()).toEqual({});
  setUsualView("photos", "list");
  expect(open()).toEqual({ photos: "list" });
});

it("changes for now, until the site is closed, and leaves the usual alone", () => {
  setUsualView("photos", "list");
  changeView("photos", "grid");
  expect(usualView("photos")).toBe("list");
  expect(open()).toEqual({});
  vi.stubGlobal("sessionStorage", store());
  expect(open()).toEqual({ photos: "list" });
});

it("shows a new usual at once, over what was changed for now", () => {
  changeView("size", "large");
  setUsualView("size", "small");
  expect(open()).toEqual({ size: "small" });
});

it("ignores a choice that does not exist", () => {
  localStorage.setItem("size", "huge");
  expect(usualView("size")).toBe("medium");
  expect(open()).toEqual({});
});
