"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { clock } from "@/lib/player";
import { sendProgress } from "@/lib/progress";
import { markViewed } from "@/lib/viewed";
import { Icon } from "./Icon";

/** Watched so long before it counts as begun. */
const BEGUN_S = 60;
const SAVE_EVERY_S = 30;
/** Opened by mistake and closed at once is not a view. */
const VIEWED_S = 15;
/** Go back a little: the place is a guess, and one likes to hear where it was. */
const BACK_S = 15;

/**
 * Drive's player. It does not say where it is, so the time the page is in
 * sight is counted instead: pauses and jumps are not seen. A locked phone stops
 * it, and nothing here can change that: `sound` is where the talk is as audio.
 */
export function VideoPlayer({ id, name, left, sound }: { id: string; name: string; left: number; sound?: string }) {
  const [from, setFrom] = useState(Math.max(0, left - BACK_S));

  useEffect(() => {
    let watched = 0;
    let saved = 0;
    let before = Date.now();
    const save = () => {
      if (watched < (from ? 10 : BEGUN_S) || watched === saved) return;
      saved = watched;
      void sendProgress(id, from + watched);
    };
    const timer = setInterval(() => {
      const now = Date.now();
      // A computer that slept did not watch.
      if (!document.hidden) watched += Math.min((now - before) / 1000, 2);
      before = now;
      if (watched >= VIEWED_S) markViewed(id);
      if (watched - saved >= SAVE_EVERY_S) save();
    }, 1000);
    const onHide = () => document.hidden && save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [id, from]);

  return (
    <div className="player">
      {/* The ring turns behind the player and is covered once Drive has drawn it. */}
      <div className="video">
        <iframe
          // Another video is another frame: a changed address would add a step to "back".
          key={`${id} ${from}`}
          // Play was pressed on the way here. Opened by its address, the browser waits for a press.
          src={`https://drive.google.com/file/d/${encodeURIComponent(id)}/preview?autoplay=1${from ? `&t=${from}` : ""}`}
          title={name}
          allow="autoplay; fullscreen"
          allowFullScreen
        />
      </div>
      {from > 0 && (
        <p className="resumed">
          Продължава от около {clock(from)}.
          <button
            type="button"
            className="soft-button"
            onClick={() => {
              void sendProgress(id, 0);
              setFrom(0);
            }}
          >
            Отначало
          </button>
        </p>
      )}
      {sound && (
        <p className="sound">
          <Link className="soft-button" href={sound} prefetch={false}>
            <Icon name="audio" />
            Слушай само звука
          </Link>
          Продължава и при заключен екран.
        </p>
      )}
    </div>
  );
}
