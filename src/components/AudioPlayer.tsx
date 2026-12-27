"use client";

import { useEffect, useRef, useState } from "react";
import { driveViewUrl } from "@/lib/drive/types";
import { audioUrl, createDeck } from "@/lib/player";

type Props = {
  tracks: { id: string; name: string }[];
  start: number;
  apiKey: string;
};

export function AudioPlayer({ tracks, start, apiKey }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const deck = useRef<ReturnType<typeof createDeck>>(null);
  const [{ index, failed }, setNow] = useState({ index: start, failed: false });
  const track = tracks[index];
  const first = index === 0;
  const last = index === tracks.length - 1;

  const go = (to: number) => deck.current?.load(to, true);

  // `src` is set here, not in the markup: React must not reset it on a render,
  // and an error before hydration would be lost.
  useEffect(() => {
    deck.current = createDeck(
      audio.current!,
      tracks.map(({ id }) => id),
      (id) => audioUrl(id, apiKey),
      (to, broken) => setNow({ index: to, failed: broken }),
    );
    deck.current.load(start, false);
  }, [tracks, start, apiKey]);

  // Title and previous/next on the lock screen.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({ title: track.name });
    session.setActionHandler("previoustrack", first ? null : () => deck.current?.load(index - 1, true));
    session.setActionHandler("nexttrack", last ? null : () => deck.current?.load(index + 1, true));
    return () => {
      session.metadata = null;
      session.setActionHandler("previoustrack", null);
      session.setActionHandler("nexttrack", null);
    };
  }, [track, index, first, last]);

  return (
    <>
      <h1>{track.name}</h1>
      {/* No referrer policy here: the key is accepted by referrer. */}
      <audio
        ref={audio}
        className="player"
        controls
        controlsList="nodownload"
        preload="metadata"
        onLoadedMetadata={() => deck.current?.loaded()}
        onTimeUpdate={() => deck.current?.progressed()}
        onEnded={() => deck.current?.ended()}
        onError={() => deck.current?.error()}
      />
      {failed && (
        <p role="alert">
          Записът не може да се пусне.{" "}
          <a className="link" href={driveViewUrl(track.id)} target="_blank" rel="noopener noreferrer">
            Отвори в Drive
          </a>
        </p>
      )}
      {/* aria-disabled, not disabled: a disabled button drops the focus. */}
      <div className="controls">
        <button type="button" aria-label="Предишен запис" aria-disabled={first} onClick={() => go(index - 1)}>
          ‹ Предишен
        </button>
        <button type="button" aria-label="Следващ запис" aria-disabled={last} onClick={() => go(index + 1)}>
          Следващ ›
        </button>
      </div>
      <ol className="tracks">
        {tracks.map(({ id, name }, i) => (
          <li key={id}>
            <button type="button" aria-current={i === index ? "true" : undefined} onClick={() => go(i)}>
              {name}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
