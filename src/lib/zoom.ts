/** How many times larger a picture is, and how far its middle is from the middle of the screen. */
export type Zoom = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };

export const WHOLE: Zoom = { scale: 1, x: 0, y: 0 };
export const MOST = 6;

/** Larger or smaller by `times`, while the place at x, y (from the middle of the screen) stays where it is. */
export function zoomAt({ scale, x, y }: Zoom, times: number, at: { x: number; y: number }): Zoom {
  const next = Math.min(MOST, Math.max(1, scale * times));
  const by = next / scale;
  return { scale: next, x: at.x - (at.x - x) * by, y: at.y - (at.y - y) * by };
}

/** No emptiness is let in beside a picture that covers the screen; one that does not stays in the middle. */
export function kept({ scale, x, y }: Zoom, picture: Size, screen: Size): Zoom {
  const within = (value: number, side: "width" | "height") => {
    const over = Math.max(0, (picture[side] * scale - screen[side]) / 2);
    return Math.min(over, Math.max(-over, value));
  };
  return { scale, x: within(x, "width"), y: within(y, "height") };
}
