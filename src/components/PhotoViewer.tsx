"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type SyntheticEvent, type TouchEvent } from "react";
import { fileTitle, thumbUrl } from "@/lib/drive/types";
import { markViewed } from "@/lib/viewed";
import { orNone, toggled } from "@/lib/picking";
import { AddDialog } from "./AddTo";
import { FileHeart } from "./FileHeart";
import { Icon } from "./Icon";
import { PhotoInfo } from "./PhotoInfo";
import { PickAll, PickDay, setPicking, usePicking } from "./Picking";
import { ZoomPhoto } from "./ZoomPhoto";

const SWIPE_PX = 50;
/** A finger held so long on a photo chooses it. */
const HOLD_MS = 450;

/** Which way a finger drag moves through the photos: -1, 0 or 1. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** Wider than any photo: Google then gives it as it was taken. */
const WHOLE_PX = 8000;

const RETRIES = 3;

/** Google refuses some when many are asked for at once; a little later it gives them. */
function tryAgain({ currentTarget: img }: SyntheticEvent<HTMLImageElement>) {
  const tries = Number(img.dataset.tries ?? 0);
  if (tries >= RETRIES) return;
  img.dataset.tries = String(tries + 1);
  setTimeout(() => {
    const { src } = img;
    img.src = src;
  }, (tries + 1) * 1500 + Math.random() * 1500);
}

/** The next `count` photos under a heading; `mark` is what the edge says from here on. */
export type PhotoSection = { key: string; mark?: { label: string; year: string }; title: string; count: number };

/** Before the list knows a photo's sides; gallery.css says the same. */
const USUAL_RATIO = 1.33;
/** All of them in one row, in heights of the row. */
const widthOf = (photos: { ratio?: number }[]) =>
  Math.round(photos.reduce((sum, { ratio = USUAL_RATIO }) => sum + ratio, 0) * 100) / 100;

type Props = { photos: { id: string; name: string; ratio?: number }[]; sections?: PhotoSection[] };

export function PhotoViewer({ photos, sections }: Props) {
  // A modal <dialog> brings Esc, the focus trap and focus return with it.
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  // The photo whose large picture is here, or never will be.
  const [ready, setReady] = useState("");
  const [informed, setInformed] = useState(false);
  // While photos are being chosen, a tap ticks one instead of opening it.
  const picking = usePicking("album");
  const other = usePicking() && !picking;
  const holding = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The finger that chose a photo by holding must not open it as it leaves.
  const held = useRef(false);
  const chosen = picking && new Set([...picking.have, ...picking.files]);
  const [adding, setAdding] = useState<string | null>(null);
  const photo = index === null ? undefined : photos[index];

  // Not those only passed on the way to another.
  const open = photo?.id;
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => markViewed(open), 1500);
    return () => clearTimeout(timer);
  }, [open]);

  const move = (step: number) =>
    setIndex((i) =>
      i === null ? i : Math.min(Math.max(i + step, 0), photos.length - 1),
    );

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  }

  function onTouchStart({ touches, currentTarget }: TouchEvent) {
    // Two fingers, or a drag on a zoomed picture, are not a swipe.
    const zoomed = (window.visualViewport?.scale ?? 1) > 1 || !!currentTarget.querySelector("[data-zoomed]");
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

  const pick = (id: string) => setPicking(orNone(toggled(picking ?? { kind: "album", have: [], files: [] }, id)));

  function onHold({ currentTarget, touches }: TouchEvent<HTMLButtonElement>) {
    const id = currentTarget.dataset.id!;
    held.current = false;
    clearTimeout(holding.current);
    // Two fingers change the size.
    if (picking || other || touches.length > 1) return;
    holding.current = setTimeout(() => {
      held.current = true;
      navigator.vibrate?.(15);
      pick(id);
    }, HOLD_MS);
  }
  const letGo = () => clearTimeout(holding.current);

  const grid = (from: number, count: number) => (
      <ul className="photos sized">
        {photos.slice(from, from + count).map(({ id, name, ratio }, at) => {
          const i = from + at;
          return (
          <li key={id} style={ratio ? ({ "--ratio": ratio } as CSSProperties) : undefined}>
            <button
              type="button"
              aria-pressed={chosen ? chosen.has(id) : undefined}
              data-there={picking?.have.includes(id) || undefined}
              data-id={id}
              onTouchStart={onHold}
              onTouchMove={letGo}
              onTouchEnd={letGo}
              onTouchCancel={letGo}
              // The phone's own menu for a picture comes with the same gesture.
              onContextMenu={(event) => (event.nativeEvent as globalThis.PointerEvent).pointerType === "touch" && event.preventDefault()}
              onClick={() => {
                if (held.current) return void (held.current = false);
                if (picking) return pick(id);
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
                onError={tryAgain}
              />
              {/* Seen in the list only; the picture already says it. */}
              <span className="name" aria-hidden="true">
                {fileTitle(name)}
              </span>
            </button>
            {!picking && !other && <button type="button" className="tick" aria-label={`Избери: ${fileTitle(name)}`} onClick={() => pick(id)} />}
          </li>
          );
        })}
      </ul>
  );
  const starts = (sections ?? []).map((_, i) => sections!.slice(0, i).reduce((sum, { count }) => sum + count, 0));

  return (
    <>
      {/* While choosing, each day has its own tick. */}
      {!(sections && picking) && <PickAll kind="album" files={photos.map(({ id }) => id)} what="снимки" />}
      {sections
        ? sections.map(({ key, mark, title, count }, i) => (
            <section key={key} style={{ "--wide": widthOf(photos.slice(starts[i], starts[i] + count)), "--count": count } as CSSProperties}>
              <div className="day" data-mark={mark?.label} data-year={mark?.year}>
                <PickDay files={photos.slice(starts[i], starts[i] + count).map(({ id }) => id)} title={title} />
                <h2>{title}</h2>
              </div>
              {grid(starts[i], count)}
            </section>
          ))
        : grid(0, photos.length)}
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
          {/* First, so that the buttons are over it. Keyed, so the last picture does not linger while the next loads. */}
          {photo && <ZoomPhoto key={photo.id} src={thumbUrl(photo.id, 2048)} full={thumbUrl(photo.id, WHOLE_PX)} alt={photo.name} onDone={() => setReady(photo.id)} />}
          {photo && <FileHeart key={`heart ${photo.id}`} id={photo.id} name={fileTitle(photo.name)} />}
          {photo && (
            <button type="button" className="add" aria-label="Добави в албум" title="Добави в албум" onClick={() => setAdding(photo.id)}>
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
          files={[adding]}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  );
}
