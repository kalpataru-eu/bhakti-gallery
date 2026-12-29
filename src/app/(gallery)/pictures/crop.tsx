"use client";

import { useEffect, useRef, useState } from "react";

const SIDE = 480;
const MOST = 4;

type Props = { file: File; busy: boolean; onDone: (photo: Blob) => void; onLeave: (why?: string) => void };

/** The photo in its circle: dragged into place and made larger, then cut to a small square. */
export function Crop({ file, busy, onDone, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  // `x` and `y` are the middle of the square, as parts of the picture.
  const [{ zoom, x, y }, place] = useState({ zoom: 1, x: 0.5, y: 0.5 });
  const from = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setPicture(image);
    image.onerror = () => setFailed(true);
    image.src = url;
    return () => {
      // Letting go of the address ends the loading, which is no broken photo.
      image.onload = image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const width = picture?.naturalWidth ?? 1;
  const height = picture?.naturalHeight ?? 1;

  /** Keeps the square inside the picture. */
  function move(next: { zoom: number; x: number; y: number }) {
    const half = Math.min(width, height) / next.zoom / 2;
    const inside = (at: number, whole: number) => Math.min(1 - half / whole, Math.max(half / whole, at));
    place({ zoom: next.zoom, x: inside(next.x, width), y: inside(next.y, height) });
  }

  useEffect(() => {
    const paper = canvas.current?.getContext("2d");
    if (!paper || !picture) return;
    const side = Math.min(width, height) / zoom;
    paper.fillStyle = "#fff";
    paper.fillRect(0, 0, SIDE, SIDE);
    paper.imageSmoothingQuality = "high";
    paper.drawImage(picture, x * width - side / 2, y * height - side / 2, side, side, 0, 0, SIDE, SIDE);
  }, [picture, width, height, zoom, x, y]);

  if (failed) {
    return (
      <span role="alert">
        Тази снимка не може да се отвори. Избери JPG или PNG.{" "}
        <button type="button" onClick={() => onLeave()}>Добре</button>
      </span>
    );
  }
  return (
    <div className="crop">
      <canvas
        ref={canvas}
        width={SIDE}
        height={SIDE}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          from.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (!from.current) return;
          const scale = Math.min(width, height) / zoom / event.currentTarget.clientWidth;
          const [dx, dy] = [event.clientX - from.current.x, event.clientY - from.current.y];
          from.current = { x: event.clientX, y: event.clientY };
          move({ zoom, x: x - (dx * scale) / width, y: y - (dy * scale) / height });
        }}
        onPointerUp={() => (from.current = null)}
        onPointerCancel={() => (from.current = null)}
      />
      <small>Премести снимката с пръст или мишка</small>
      <input
        type="range"
        min={1}
        max={MOST}
        step={0.01}
        value={zoom}
        aria-label="Приближи"
        onChange={(event) => move({ zoom: Number(event.target.value), x, y })}
      />
      <span>
        <button
          type="button"
          disabled={busy || !picture}
          onClick={() =>
            canvas.current?.toBlob((photo) => (photo ? onDone(photo) : onLeave("Не стана. Опитай с друга снимка.")), "image/jpeg", 0.88)
          }
        >
          {busy ? "Записвам…" : "Запази"}
        </button>{" "}
        <button type="button" disabled={busy} onClick={() => onLeave()}>
          Откажи
        </button>
      </span>
    </div>
  );
}
