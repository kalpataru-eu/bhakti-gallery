"use client";

import { useEffect, useRef } from "react";
import { kept, WHOLE, zoomAt, type Zoom } from "@/lib/zoom";

type Point = { x: number; y: number };

const TAP_MS = 300;
/** A finger that moved less has not dragged. */
const TAP_PX = 10;
/** Two taps closer than this are of one place. */
const SAME_PX = 40;
const TAP_SCALE = 2.5;

const middle = (points: Point[]): Point => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
  y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});
const apart = ([a, b]: Point[]) => (b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);

type Props = { src: string; /** The same in all its detail, fetched once it is made larger. */ full: string; alt: string; onDone: () => void };

/** The open photo: two fingers, two quick taps or the wheel make it larger, a drag moves it. Key it by the photo. */
export function ZoomPhoto({ src, full, alt, onDone }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const box = frame.current!;
    const img = picture.current!;
    const fingers = new Map<number, Point>();
    let zoom: Zoom = WHOLE;
    let moved = 0;
    let downAt = 0;
    let lastTap = { at: 0, x: 0, y: 0 };

    let asked = false;
    function sharpen() {
      if (asked) return;
      asked = true;
      const whole = new Image();
      whole.referrerPolicy = "no-referrer";
      whole.onload = () => {
        if (!img.isConnected) return;
        // On a wide screen it may lie larger than the first one did: it must not jump.
        const width = img.offsetWidth;
        img.addEventListener("load", () => show({ ...zoom, scale: Math.max(1, (zoom.scale * width) / img.offsetWidth) }), { once: true });
        img.src = whole.src;
      };
      whole.src = full;
    }

    function show(next: Zoom, slowly = false) {
      zoom = kept(next, { width: img.offsetWidth, height: img.offsetHeight }, { width: box.clientWidth, height: box.clientHeight });
      img.style.transition = slowly ? "transform 0.2s" : "";
      img.style.transform = zoom.scale > 1 ? `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` : "";
      // PhotoViewer turns no photos by a drag while this is there.
      box.toggleAttribute("data-zoomed", zoom.scale > 1);
      if (zoom.scale > 1) sharpen();
    }
    const place = ({ clientX, clientY }: MouseEvent): Point => {
      const { left, top, width, height } = box.getBoundingClientRect();
      return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
    };

    function down(event: PointerEvent) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      box.setPointerCapture(event.pointerId);
      if (!fingers.size) {
        moved = 0;
        downAt = event.timeStamp;
      } else moved = Infinity; // Two fingers are no tap.
      fingers.set(event.pointerId, place(event));
    }
    function move(event: PointerEvent) {
      const old = fingers.get(event.pointerId);
      if (!old) return;
      const before = [...fingers.values()];
      const now = place(event);
      fingers.set(event.pointerId, now);
      const after = [...fingers.values()];
      moved += Math.hypot(now.x - old.x, now.y - old.y);
      const [from, to] = [middle(before), middle(after)];
      const grown = apart(before) ? apart(after) / apart(before) : 1;
      if (zoom.scale === 1 && grown === 1) return;
      const larger = zoomAt(zoom, grown, from);
      show({ ...larger, x: larger.x + to.x - from.x, y: larger.y + to.y - from.y });
    }
    function up(event: PointerEvent) {
      if (!fingers.delete(event.pointerId) || fingers.size) return;
      if (event.type === "pointercancel" || moved > TAP_PX || event.timeStamp - downAt > TAP_MS) return;
      const at = place(event);
      const twice = event.timeStamp - lastTap.at < TAP_MS && Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < SAME_PX;
      lastTap = twice ? { at: 0, x: 0, y: 0 } : { at: event.timeStamp, ...at };
      if (twice) show(zoom.scale > 1 ? WHOLE : zoomAt(zoom, TAP_SCALE, at), true);
    }
    function wheel(event: WheelEvent) {
      event.preventDefault();
      show(zoomAt(zoom, Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.002)), place(event)));
    }

    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    box.addEventListener("wheel", wheel, { passive: false });
    // The phone is turned, or the information opens beside it.
    const watch = new ResizeObserver(() => show(zoom));
    watch.observe(box);
    return () => {
      watch.disconnect();
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("wheel", wheel);
    };
  }, [full]);

  return (
    <div ref={frame} className="zoom">
      {/* eslint-disable-next-line @next/next/no-img-element -- no bytes through our server */}
      <img ref={picture} src={src} alt={alt} draggable={false} referrerPolicy="no-referrer" onLoad={onDone} onError={onDone} />
    </div>
  );
}
