"use client";

import { useEffect } from "react";
import { changeView, CHOICES, pinched, type ViewChoice } from "@/lib/view";
import { viewChanged } from "./ViewSwitch";

const gap = ([a, b]: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** Two fingers apart make the photos of the page larger, together smaller. */
export function Pinch() {
  useEffect(() => {
    let from = 0;
    const root = document.documentElement;

    function start(event: TouchEvent) {
      const at = event.target as Element;
      from = 0;
      if (event.touches.length !== 2 || root.dataset.photos === "list" || at.closest("dialog") || !at.closest(".gallery")) return;
      from = gap(event.touches);
      if (event.cancelable) event.preventDefault();
    }

    function move(event: TouchEvent) {
      if (!from || event.touches.length !== 2) return;
      // Or the browser would zoom the whole page.
      if (event.cancelable) event.preventDefault();
      const now = gap(event.touches);
      const size = (root.dataset.size as ViewChoice<"size"> | undefined) ?? CHOICES.size[0];
      const next = pinched(size, now / from);
      if (next === size) return;
      from = now;

      // What is between the fingers stays there.
      const [a, b] = event.touches;
      const y = (a.clientY + b.clientY) / 2;
      const kept = document.elementFromPoint((a.clientX + b.clientX) / 2, y)?.closest(".gallery li, .gallery section");
      changeView("size", next);
      viewChanged();
      if (!kept) return;
      const { top, bottom, height } = kept.getBoundingClientRect();
      if (kept.matches("li")) window.scrollBy({ top: top + height / 2 - y, behavior: "instant" });
      else if (top > y || bottom < y) window.scrollBy({ top: top - y, behavior: "instant" });
    }

    const end = () => {
      from = 0;
    };
    // React's own are passive: they cannot hold the browser back.
    window.addEventListener("touchstart", start, { passive: false });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, []);
  return null;
}
