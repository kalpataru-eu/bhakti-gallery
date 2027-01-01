"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { driveViewUrl, fileTitle } from "@/lib/drive/types";
import { clock } from "@/lib/player";
import { AddButton } from "./AddTo";
import { FileHeart } from "./FileHeart";
import { Icon } from "./Icon";
import { playerHref, useListening } from "./Listening";

const SKIP_S = 15;
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
/** Pulled down this far, it folds. */
const PULL_PX = 90;

/** The large player, over the page it was opened from; folded, it is the bar at the bottom. */
export function PlayerSheet() {
  const now = useListening();
  return now.queue && now.open ? <Sheet {...now} queue={now.queue} /> : null;
}

type Props = ReturnType<typeof useListening> & { queue: NonNullable<ReturnType<typeof useListening>["queue"]> };

function Sheet({ queue, index, failed, playing, waiting, time, length, speed, volume, go, toggle, seek, setSpeed, setVolume, setOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pulled = useRef<number | null>(null);
  const { tracks, from } = queue;
  const track = tracks[index];
  const title = fileTitle(track.name);
  const first = index === 0;
  const last = index === tracks.length - 1;
  const fold = () => dialog.current?.close();

  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label="Плейър"
      // An inner dialog's closing comes here too.
      onClose={(event) => event.target === event.currentTarget && setOpen(false)}
    >
      <section className="deck">
        <div
          className="sheet-top"
          onPointerDown={({ clientY }) => (pulled.current = clientY)}
          onPointerMove={({ clientY }) => {
            if (pulled.current !== null && clientY - pulled.current > PULL_PX) fold();
          }}
          onPointerUp={() => (pulled.current = null)}
          onPointerCancel={() => (pulled.current = null)}
        >
          <button type="button" aria-label="Свий плейъра" onClick={fold}>
            <Icon name="down" />
          </button>
          <p>{track.note ?? from}</p>
          <span className="disc" data-playing={playing || undefined}>
            <Icon name="audio" />
          </span>
        </div>
        <h2 title={track.name}>{title}</h2>
        <p className="place">
          Запис {index + 1} от {tracks.length}
          {waiting && playing && !failed && " · Зарежда…"}
        </p>
        {failed && (
          <p role="alert">
            Записът не може да се пусне.{" "}
            <a className="link" href={driveViewUrl(track.id)} target="_blank" rel="noopener noreferrer">
              Отвори в Drive
            </a>
          </p>
        )}
        <div className="seek">
          <input
            type="range"
            aria-label="Място в записа"
            aria-valuetext={`${clock(time)} от ${clock(length)}`}
            min={0}
            max={Math.max(length, 1)}
            step={1}
            value={Math.min(time, Math.max(length, 1))}
            disabled={!length}
            style={{ "--done": `${length ? (time / length) * 100 : 0}%` } as CSSProperties}
            onChange={(event) => seek(Number(event.target.value))}
          />
          <span>{clock(time)}</span>
          <span>{length ? clock(length) : "–:––"}</span>
        </div>
        {/* aria-disabled, not disabled: a disabled button drops the focus. */}
        <div className="buttons">
          <button type="button" aria-label="Предишен запис" aria-disabled={first} onClick={() => go(index - 1)}>
            <Icon name="prev" />
          </button>
          <button type="button" aria-label={`${SKIP_S} секунди назад`} onClick={() => seek(time - SKIP_S)}>
            −{SKIP_S}
          </button>
          <button type="button" className="main" data-waiting={(waiting && playing && !failed) || undefined} aria-label={playing ? "Пауза" : "Пусни"} onClick={toggle}>
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <button type="button" aria-label={`${SKIP_S} секунди напред`} onClick={() => seek(time + SKIP_S)}>
            +{SKIP_S}
          </button>
          <button type="button" aria-label="Следващ запис" aria-disabled={last} onClick={() => go(index + 1)}>
            <Icon name="next" />
          </button>
        </div>
        <div className="tune">
          <label>
            Скорост
            <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              {SPEEDS.map((value) => (
                <option key={value} value={value}>
                  {String(value).replace(".", ",")}×
                </option>
              ))}
            </select>
          </label>
          <label className="volume">
            <Icon name="volume" />
            <input
              type="range"
              aria-label="Сила на звука"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              style={{ "--done": `${volume * 100}%` } as CSSProperties}
              onChange={(event) => setVolume(Number(event.target.value))}
            />
          </label>
        </div>
        <div className="keep">
          <FileHeart id={track.id} name={title} />
          <AddButton kind="playlist" files={[track.id]} />
          <Link className="soft-button" href={playerHref(queue, index)} prefetch={false} data-opens-player onClick={fold}>
            <Icon name="list" />
            Списък
          </Link>
        </div>
      </section>
    </dialog>
  );
}
