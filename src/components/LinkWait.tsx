"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

// A page that is there at once needs no sign.
const PATIENCE_MS = 120;
// A page that never came must not turn forever.
const GIVE_UP_MS = 20_000;

/** Marks the link that was pressed until its page is here; the styles make it turn. */
export function LinkWait() {
  const pathname = usePathname();
  const params = useSearchParams();
  const stop = useRef(() => {});

  // Another address: the page is here.
  useEffect(() => stop.current(), [pathname, params]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link || link.target || link.origin !== location.origin) return;
      if (link.pathname + link.search === location.pathname + location.search) return;
      stop.current();
      const start = setTimeout(() => link.setAttribute("data-waiting", ""), PATIENCE_MS);
      const end = setTimeout(() => stop.current(), GIVE_UP_MS);
      stop.current = () => {
        clearTimeout(start);
        clearTimeout(end);
        link.removeAttribute("data-waiting");
      };
    }
    // Back to a page the browser kept: nothing is on its way there.
    const onShow = () => stop.current();
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", onShow);
    return () => {
      stop.current();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  return null;
}
