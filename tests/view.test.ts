import { beforeEach, expect, it, vi } from "vitest";
import { changeView, pinched, setUsualView, usualView, VIEW_SCRIPT } from "@/lib/view";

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

it("keeps the menu of folders folded, and unfolds it for now", () => {
  setUsualView("folders", "hidden");
  expect(open()).toEqual({ folders: "hidden" });
  changeView("folders", "shown");
  expect(open()).toEqual({});
  expect(usualView("folders")).toBe("hidden");
});

it("takes the next size when two fingers go apart or together", () => {
  expect(pinched("medium", 1.5)).toBe("large");
  expect(pinched("medium", 0.6)).toBe("small");
  expect(pinched("medium", 1.1)).toBe("medium");
  expect(pinched("large", 2)).toBe("large");
  expect(pinched("small", 0.5)).toBe("small");
});

it("forgets a list chosen while everyone had the button", () => {
  localStorage.setItem("photos", "list");
  expect(open()).toEqual({});
  expect(usualView("photos")).toBe("grid");
});

it("ignores a choice that does not exist", () => {
  localStorage.setItem("size", "huge");
  expect(usualView("size")).toBe("medium");
  expect(open()).toEqual({});
});
