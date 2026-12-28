import { afterEach, expect, it, vi } from "vitest";
import { chooseTheme, currentTheme, THEME_SCRIPT } from "@/lib/theme";

/** As much of a page as the script and the menu touch. */
function page(stored: string | null, storage = true) {
  const metas: { name?: string; content?: string; setAttribute(k: "content", v: string): void }[] = [];
  const kept = { theme: stored };
  const root = { dataset: {} as { theme?: string } };
  vi.stubGlobal("document", {
    documentElement: root,
    head: { appendChild: (meta: (typeof metas)[number]) => metas.push(meta) },
    createElement: () => ({
      setAttribute(this: { content?: string }, _: string, value: string) {
        this.content = value;
      },
    }),
    querySelector: () => metas[0] ?? null,
  });
  const refuse = () => {
    throw new Error("denied");
  };
  vi.stubGlobal("localStorage", {
    getItem: storage ? () => kept.theme : refuse,
    setItem: storage ? (_: string, value: string) => (kept.theme = value) : refuse,
  });
  new Function(THEME_SCRIPT)();
  return { metas, kept };
}

afterEach(() => vi.unstubAllGlobals());

it("is dark unless light was chosen", () => {
  for (const stored of [null, "dark", "something else"]) {
    page(stored);
    expect(currentTheme()).toBe("dark");
  }
  const { metas } = page("light");
  expect(currentTheme()).toBe("light");
  expect(metas[0].content).toBe("#ffffff");
});

it("remembers the choice for the next page", () => {
  const { metas, kept } = page(null);
  chooseTheme("light");
  expect(currentTheme()).toBe("light");
  expect(metas[0].content).toBe("#ffffff");
  page(kept.theme);
  expect(currentTheme()).toBe("light");
});

it("still works where the browser keeps nothing", () => {
  page(null, false);
  expect(currentTheme()).toBe("dark");
  chooseTheme("light");
  expect(currentTheme()).toBe("light");
});
