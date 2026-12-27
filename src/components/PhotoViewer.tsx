"use client";

import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { thumbUrl } from "@/lib/drive/types";

const SWIPE_PX = 50;

/** Which way a finger drag moves through the photos: -1, 0 or 1. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function PhotoViewer({ photos }: { photos: { id: string; name: string }[] }) {
  // A modal <dialog> brings Esc, the focus trap and focus return with it.
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const photo = index === null ? undefined : photos[index];

  const move = (step: number) =>
    setIndex((i) =>
      i === null ? i : Math.min(Math.max(i + step, 0), photos.length - 1),
    );

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  }

  function onTouchStart({ touches }: TouchEvent) {
    // Two fingers, or a drag on a zoomed picture, are not a swipe.
    const zoomed = (window.visualViewport?.scale ?? 1) > 1;
    touch.current =
      touches.length === 1 && !zoomed
        ? { x: touches[0].clientX, y: touches[0].clientY }
        : null;
  }

  function onTouchEnd({ changedTouches }: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const end = changedTouches[0];
    move(swipeStep(end.clientX - start.x, end.clientY - start.y));
  }

  return (
    <>
      <ul className="photos">
        {photos.map(({ id, name }, i) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => {
                setIndex(i);
                dialog.current?.showModal();
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- no bytes through our server */}
              <img src={thumbUrl(id, 400)} alt={name} loading="lazy" referrerPolicy="no-referrer" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="viewer"
        aria-label={photo?.name}
        onClose={() => setIndex(null)}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button type="button" className="close" aria-label="Затвори" onClick={() => dialog.current?.close()}>
          ✕
        </button>
        {photo && (
          // Keyed, so the last picture does not linger while the next loads.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photo.id} src={thumbUrl(photo.id, 2048)} alt={photo.name} referrerPolicy="no-referrer" />
        )}
        {/* aria-disabled, not disabled: a disabled button drops the focus. */}
        <button type="button" className="prev" aria-label="Предишна снимка" aria-disabled={index === 0} onClick={() => move(-1)}>
          ‹
        </button>
        <button type="button" className="next" aria-label="Следваща снимка" aria-disabled={index === photos.length - 1} onClick={() => move(1)}>
          ›
        </button>
      </dialog>
    </>
  );
}
