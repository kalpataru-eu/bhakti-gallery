"use client";

import { useState } from "react";
import { fileTitle } from "@/lib/drive/types";
import { AddDialog } from "./AddTo";
import { Icon } from "./Icon";
import { useListening } from "./Listening";

/** What is playing, at the bottom of every page; a tap opens the large player. */
export function MiniPlayer() {
  const { queue, index, open, setOpen, playing, waiting, failed, time, length, toggle } = useListening();
  const [adding, setAdding] = useState(false);
  if (!queue || open) return null;
  const { id, name, note } = queue.tracks[index];
  const title = fileTitle(name);
  const from = failed ? "Записът не може да се пусне" : (note ?? queue.from);
  return (
    <section className="mini" aria-label="Слушате">
      <button type="button" className="mini-open" aria-label={`Отвори плейъра: ${title}`} onClick={() => setOpen(true)}>
        <span className="mini-cover">
          <Icon name="audio" />
        </span>
        <span className="mini-text">
          <strong>{title}</strong>
          {from && <small>{from}</small>}
        </span>
      </button>
      <button type="button" aria-label="Добави в плейлист" onClick={() => setAdding(true)}>
        <span className="mini-plus">
          <Icon name="plus" />
        </span>
      </button>
      <button type="button" className="mini-play" aria-label={playing ? "Пауза" : "Пусни"} data-waiting={(waiting && playing) || undefined} onClick={toggle}>
        <Icon name={playing ? "pause" : "play"} />
      </button>
      <span className="mini-done" aria-hidden="true">
        <span style={{ width: `${length ? Math.min(100, (time / length) * 100) : 0}%` }} />
      </span>
      {adding && <AddDialog kind="playlist" files={[id]} onClose={() => setAdding(false)} />}
    </section>
  );
}
