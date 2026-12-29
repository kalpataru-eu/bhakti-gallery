import { expect, it } from "vitest";
import { kept, MOST, WHOLE, zoomAt } from "@/lib/zoom";

it("keeps the place between the fingers where it is", () => {
  const at = { x: 100, y: -50 };
  const once = zoomAt(WHOLE, 2, at);
  expect(once).toEqual({ scale: 2, x: -100, y: 50 });
  // The same place of the picture is still under the fingers.
  const twice = zoomAt(once, 1.5, at);
  expect((at.x - twice.x) / twice.scale).toBeCloseTo((at.x - once.x) / once.scale);
});

it("is never smaller than whole, nor larger than the most", () => {
  expect(zoomAt(WHOLE, 0.3, { x: 10, y: 10 })).toEqual(WHOLE);
  expect(zoomAt(WHOLE, 100, { x: 0, y: 0 }).scale).toBe(MOST);
});

it("does not let the picture leave the screen", () => {
  const screen = { width: 400, height: 800 };
  const picture = { width: 400, height: 300 };
  // Wider than the screen by 400, still lower than it.
  expect(kept({ scale: 2, x: 900, y: 70 }, picture, screen)).toEqual({ scale: 2, x: 200, y: 0 });
  expect(kept({ scale: 4, x: -50, y: -900 }, picture, screen)).toEqual({ scale: 4, x: -50, y: -200 });
});
