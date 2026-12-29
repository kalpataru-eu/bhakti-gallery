"use client";

import { useEffect } from "react";
import { takeViewed } from "@/lib/viewed";

const EVERY_S = 60;

const playing = () => [...document.querySelectorAll("audio")].some((audio) => !audio.paused);

/** Tells the server that the member is here: while the site is in sight, or a recording plays. */
export function Pulse() {
  useEffect(() => {
    let seconds = 0;
    let before = Date.now();
    const count = () => {
      const now = Date.now();
      const passed = (now - before) / 1000;
      before = now;
      // Out of sight the browser wakes us once a minute; a computer that slept was not here.
      if (playing()) seconds += Math.min(passed, 65);
      else if (!document.hidden) seconds += Math.min(passed, 5);
    };
    const send = () => {
      const viewed = takeViewed();
      const whole = Math.floor(seconds);
      seconds -= whole;
      void fetch("/api/pulse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seconds: whole, viewed }),
        keepalive: true,
      }).catch(() => {});
    };
    const timer = setInterval(() => {
      count();
      if (seconds >= EVERY_S) send();
    }, 1000);
    const onHide = () => {
      // Counted before it went out of sight, and not while it was there.
      if (document.hidden) {
        seconds += playing() ? 0 : Math.min((Date.now() - before) / 1000, 5);
        before = Date.now();
        send();
      } else before = Date.now();
    };
    // The visit itself, however short.
    send();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);
  return null;
}
