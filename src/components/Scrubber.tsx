"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** A month's or a year's place on the page, 0 at the top and 1 at the end. */
type Mark = { at: number; label: string; year: string };

/** Years closer than this on the edge would cover each other. */
const YEAR_PX = 26;
const DOT_PX = 9;
/** On a phone the handle leaves so long after the last scroll. */
const REST_MS = 1500;

/** Which marks get a year written, which a dot; the rest would not fit. */
export function placeMarks(marks: Mark[], height: number): { at: number; year?: string }[] {
  const shown: { at: number; year?: string }[] = [];
  let year = "";
  // Years first: a dot gives way to them.
  for (const mark of marks) {
    if (mark.year === year) continue;
    const last = shown.at(-1);
    if (last && (mark.at - last.at) * height < YEAR_PX) continue;
    year = mark.year;
    shown.push({ at: mark.at, year });
  }
  const years = [...shown];
  let before = -Infinity;
  for (const { at } of marks) {
    const free = years.every((one) => Math.abs(one.at - at) * height >= YEAR_PX / 2 + DOT_PX / 2);
    if (!free || (at - before) * height < DOT_PX) continue;
    before = at;
    shown.push({ at });
  }
  return shown.sort((a, b) => a.at - b.at);
}

/** The last month that starts at this place or above it. */
export const markAt = (marks: Mark[], at: number): Mark | undefined =>
  marks.findLast((mark) => mark.at <= at + 0.0005) ?? marks[0];

/** The whole page, not only as far as it scrolls: else the last years of a short one would fall together. */
const whole = () => Math.max(1, document.documentElement.scrollHeight);

/** The years at the edge, to drag through the whole page, as in Google Photos. */
export function Scrubber() {
  const rail = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [height, setHeight] = useState(0);
  const [now, setNow] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const [dragged, setDragged] = useState(false);
  const [moving, setMoving] = useState(false);
  // Everything is in sight already.
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const measure = () => {
      const all = whole();
      // The bars that stay on top would cover a day put at the very top.
      const bar = document.querySelector<HTMLElement>(".heading:has(> .view)");
      const covered = bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
      setHeight(rail.current?.clientHeight ?? 0);
      setIdle(all <= window.innerHeight + 50);
      setMarks(
        [...document.querySelectorAll<HTMLElement>("[data-mark]")].map((element) => ({
          at: Math.min(1, Math.max(0, (element.getBoundingClientRect().top + window.scrollY - covered) / all)),
          label: element.dataset.mark!,
          year: element.dataset.year!,
        })),
      );
    };
    let rest: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      setNow(Math.min(1, Math.max(0, window.scrollY / whole())));
      setMoving(true);
      clearTimeout(rest);
      rest = setTimeout(() => setMoving(false), REST_MS);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    if (rail.current) watch.observe(rail.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      watch.disconnect();
      clearTimeout(rest);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const placeOf = ({ clientY }: PointerEvent) => {
    const { top, height } = rail.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientY - top) / height));
  };
  const go = (at: number) => window.scrollTo({ top: at * whole(), behavior: "instant" });

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const here = marks.indexOf(markAt(marks, now)!);
    const next = marks[Math.min(marks.length - 1, Math.max(0, here + step))];
    if (next) go(next.at);
  }

  const at = pointed ?? now;
  const line = dragged ? at : now;
  const label = markAt(marks, at)?.label;
  return (
    <div
      ref={rail}
      className="scrubber"
      role="slider"
      tabIndex={0}
      aria-label="Години"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(now * 100)}
      aria-valuetext={markAt(marks, now)?.label}
      data-idle={idle || undefined}
      data-awake={moving || dragged || undefined}
      data-dragged={dragged || undefined}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragged(true);
        const to = placeOf(event);
        setPointed(to);
        go(to);
      }}
      onPointerMove={(event) => {
        const to = placeOf(event);
        if (dragged) go(to);
        if (dragged || event.pointerType === "mouse") setPointed(to);
      }}
      onPointerUp={(event) => {
        setDragged(false);
        if (event.pointerType !== "mouse") setPointed(null);
      }}
      onPointerCancel={() => {
        setDragged(false);
        setPointed(null);
      }}
      onPointerLeave={() => !dragged && setPointed(null)}
    >
      {placeMarks(marks, height).map(({ at, year }) => (
        <span key={at} className={year ? "scrub-year" : "scrub-dot"} style={{ top: `${at * 100}%` }} aria-hidden="true">
          {year}
        </span>
      ))}
      <span className="scrub-now" style={{ top: `${line * 100}%` }} aria-hidden="true" />
      {pointed !== null && label && (
        <span className="scrub-label" style={{ top: `${at * 100}%` }} aria-hidden="true">
          {label}
        </span>
      )}
    </div>
  );
}
