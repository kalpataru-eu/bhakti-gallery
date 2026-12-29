"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { driveViewUrl, fileTitle } from "@/lib/drive/types";
import { audioUrl, clock, createDeck } from "@/lib/player";
import { isDone, isLong, sendProgress } from "@/lib/progress";
import { markViewed } from "@/lib/viewed";
import { AddButton } from "./AddTo";
import { FileHeart } from "./FileHeart";
import { Icon } from "./Icon";
import { PickAll, PickButton, usePicking } from "./Picking";

const SKIP_S = 15;
const SAVE_EVERY_S = 30;
const VIEWED_S = 15;
/** Listened to so far before it counts as begun. */
const BEGUN_S = 60;
/** A few words back, to find the thread again. */
const BACK_S = 5;
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

type Props = {
  /** `note` says where it is from, when they are not of one folder. */
  tracks: { id: string; name: string; note?: string }[];
  start: number;
  /** Where each was left the last time, in seconds. */
  left?: Record<string, number>;
  /** Start at once: play was pressed on the way here. Opened by its address, the browser refuses. */
  play?: boolean;
  /** Above the list. */
  title?: string;
};

export function AudioPlayer({ tracks, start, left, play = false, title: heading = "Записи в папката" }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const deck = useRef<ReturnType<typeof createDeck>>(null);
  const [{ index, failed }, setNow] = useState({ index: start, failed: false });
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const list = useRef<HTMLOListElement>(null);
  const picking = usePicking("playlist");
  const track = tracks[index];
  const title = fileTitle(track.name);
  const first = index === 0;
  const last = index === tracks.length - 1;

  // Kept up to date here, so that coming back to a track in the list continues it too.
  const places = useRef(new Map(Object.entries(left ?? {})));
  const saved = useRef(0);

  /** Tells the server where the recording is; called often, sends seldom. */
  const keep = useCallback((id: string, now: boolean) => {
    const { current } = audio;
    if (!current || !Number.isFinite(current.duration)) return;
    const { currentTime, duration } = current;
    if (!isLong("audio", duration) || currentTime < BEGUN_S) return;
    if (Math.abs(currentTime - saved.current) < (now ? 1 : SAVE_EVERY_S)) return;
    saved.current = currentTime;
    if (isDone(currentTime, duration)) places.current.delete(id);
    else places.current.set(id, currentTime);
    void sendProgress(id, currentTime, duration);
  }, []);

  // The last place, as the page is put away or left.
  useEffect(() => {
    const onHide = () => keep(track.id, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [keep, track.id]);

  const go = (to: number) => deck.current?.load(to, true);

  function toggle() {
    const { current } = audio;
    if (!current) return;
    if (current.paused) void current.play().catch(() => {});
    else current.pause();
  }

  function seek(to: number) {
    const { current } = audio;
    if (!current || !length) return;
    current.currentTime = Math.min(Math.max(to, 0), length);
    setTime(current.currentTime);
  }

  // Keep the current track in sight, moving the list only, never the page.
  useEffect(() => {
    const box = list.current;
    const row = box?.children[index] as HTMLElement | undefined;
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 3;
    }
  }, [index]);

  // `src` is set here, not in the markup: React must not reset it on a render,
  // and an error before hydration would be lost.
  useEffect(() => {
    deck.current = createDeck(
      audio.current!,
      tracks.map(({ id }) => id),
      audioUrl,
      (to, broken) => setNow({ index: to, failed: broken }),
      (id) => Math.max(0, (places.current.get(id) ?? 0) - BACK_S),
    );
    deck.current.load(start, play);
  }, [tracks, start, play]);

  // Title and previous/next on the lock screen.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({ title });
    session.setActionHandler("previoustrack", first ? null : () => deck.current?.load(index - 1, true));
    session.setActionHandler("nexttrack", last ? null : () => deck.current?.load(index + 1, true));
    return () => {
      session.metadata = null;
      session.setActionHandler("previoustrack", null);
      session.setActionHandler("nexttrack", null);
    };
  }, [title, index, first, last]);

  return (
    <div className="listen">
      <section className="deck" aria-label="Плейър">
        <span className="disc" data-playing={playing || undefined}>
          <Icon name="audio" />
        </span>
        <h1 title={track.name}>{title}</h1>
        {track.note && <p>{track.note}</p>}
        <p className="place">
          Запис {index + 1} от {tracks.length}
          {waiting && playing && !failed && " · Зарежда…"}
        </p>
        <audio
          ref={audio}
          controlsList="nodownload"
          preload="metadata"
          onLoadStart={() => {
            setTime(0);
            setLength(0);
          }}
          onLoadedMetadata={({ currentTarget }) => {
            deck.current?.loaded();
            // A new file starts at the normal speed again.
            currentTarget.playbackRate = speed;
          }}
          onDurationChange={({ currentTarget: { duration } }) =>
            setLength(Number.isFinite(duration) ? duration : 0)
          }
          onTimeUpdate={({ currentTarget }) => {
            deck.current?.progressed();
            setTime(currentTarget.currentTime);
            keep(track.id, false);
            if (!currentTarget.paused && currentTarget.currentTime >= VIEWED_S) markViewed(track.id);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => {
            setPlaying(false);
            keep(track.id, true);
          }}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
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
            <select
              value={speed}
              onChange={(event) => {
                const next = Number(event.target.value);
                setSpeed(next);
                if (audio.current) audio.current.playbackRate = next;
              }}
            >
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
              onChange={(event) => {
                const next = Number(event.target.value);
                setVolume(next);
                if (audio.current) audio.current.volume = next;
              }}
            />
          </label>
        </div>
        <div className="keep">
          <FileHeart id={track.id} name={title} />
          {!picking && <AddButton kind="playlist" files={[track.id]} />}
        </div>
      </section>
      <section className="queue">
        <div className="heading">
          <h2>{heading}</h2>
          {picking ? (
            <PickAll kind="playlist" files={tracks.map(({ id }) => id)} what="записи" />
          ) : tracks.length > 1 && (
            <AddButton kind="playlist" files={tracks.map(({ id }) => id)} label="Добави всички" />
          )}
        </div>
        <ol className="tracks" ref={list}>
          {tracks.map(({ id, name, note }, i) => (
            <li key={id}>
              <button
                type="button"
                title={name}
                aria-current={i === index ? "true" : undefined}
                onClick={() => (i === index ? toggle() : go(i))}
              >
                {i === index ? <Icon name={playing ? "pause" : "play"} /> : <span className="number">{i + 1}</span>}
                <span>
                  {fileTitle(name)}
                  {note && <small>{note}</small>}
                </span>
              </button>
              <FileHeart id={id} name={fileTitle(name)} />
              <PickButton kind="playlist" id={id} title={fileTitle(name)} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
