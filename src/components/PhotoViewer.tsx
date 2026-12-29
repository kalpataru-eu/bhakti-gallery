"use client";

import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { fileTitle, thumbUrl } from "@/lib/drive/types";
import { AddDialog } from "./AddTo";
import { Icon } from "./Icon";
import { PhotoInfo } from "./PhotoInfo";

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
  // The photo whose large picture is here, or never will be.
  const [ready, setReady] = useState("");
  const [informed, setInformed] = useState(false);
  // Photos ticked in the grid, while they are being chosen.
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const [adding, setAdding] = useState<string[] | null>(null);
  const photo = index === null ? undefined : photos[index];

  const move = (step: number) =>
    setIndex((i) =>
      i === null ? i : Math.min(Math.max(i + step, 0), photos.length - 1),
    );

  function tick(id: string) {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  }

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
      <div className="choose" data-on={chosen ? "" : undefined}>
        {chosen ? (
          <>
            <span role="status">Избрани: {chosen.size}</span>
            <button key="add" type="button" className="soft-button strong" disabled={!chosen.size} onClick={() => setAdding([...chosen])}>
              <Icon name="plus" />
              Добави в албум
            </button>
            <button key="all" type="button" className="soft-button" onClick={() => setChosen(new Set(photos.map(({ id }) => id)))}>
              Всички
            </button>
            <button key="stop" type="button" className="soft-button" onClick={() => setChosen(null)}>
              Отказ
            </button>
          </>
        ) : (
          <button key="start" type="button" className="soft-button" onClick={() => setChosen(new Set())}>
            Избери снимки
          </button>
        )}
      </div>
      <ul className="photos sized">
        {photos.map(({ id, name }, i) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={chosen ? chosen.has(id) : undefined}
              onClick={() => {
                if (chosen) return tick(id);
                setIndex(i);
                dialog.current?.showModal();
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- no bytes through our server */}
              <img
                src={thumbUrl(id, 400)}
                srcSet={`${thumbUrl(id, 400)} 400w, ${thumbUrl(id, 1000)} 1000w`}
                // As wide as it turns out to be, where the browser can tell.
                sizes="auto, 25rem"
                alt={name}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              {/* Seen in the list only; the picture already says it. */}
              <span className="name" aria-hidden="true">
                {fileTitle(name)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="viewer"
        aria-label={photo?.name}
        onClose={() => {
          setIndex(null);
          setInformed(false);
        }}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="stage">
          {photo && (
            <button type="button" className="add" aria-label="Добави в албум" title="Добави в албум" onClick={() => setAdding([photo.id])}>
              <Icon name="plus" />
            </button>
          )}
          <button
            type="button"
            className="about"
            aria-label="Информация за снимката"
            aria-expanded={informed}
            aria-controls="photo-info"
            onClick={() => setInformed(!informed)}
          >
            i
          </button>
          <button type="button" className="close" aria-label="Затвори" onClick={() => dialog.current?.close()}>
            ✕
          </button>
          {photo && (
            // Keyed, so the last picture does not linger while the next loads.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={photo.id}
              src={thumbUrl(photo.id, 2048)}
              alt={photo.name}
              referrerPolicy="no-referrer"
              onLoad={() => setReady(photo.id)}
              onError={() => setReady(photo.id)}
            />
          )}
          {photo && ready !== photo.id && <span className="ring" role="status" aria-label="Зарежда" />}
          {/* aria-disabled, not disabled: a disabled button drops the focus. */}
          <button type="button" className="prev" aria-label="Предишна снимка" aria-disabled={index === 0} onClick={() => move(-1)}>
            ‹
          </button>
          <button type="button" className="next" aria-label="Следваща снимка" aria-disabled={index === photos.length - 1} onClick={() => move(1)}>
            ›
          </button>
        </div>
        {photo && informed && (
          <PhotoInfo key={photo.id} id={photo.id} onLeave={() => dialog.current?.close()} />
        )}
      </dialog>
      {/* Beside the viewer, not in it: its keys and swipes would turn the photos. */}
      {adding && (
        <AddDialog
          kind="album"
          files={adding}
          onClose={(added) => {
            setAdding(null);
            if (added) setChosen(null);
          }}
        />
      )}
    </>
  );
}
