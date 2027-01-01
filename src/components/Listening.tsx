"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ahead } from "@/lib/ahead";
import { fileTitle } from "@/lib/drive/types";
import { createDeck } from "@/lib/player";
import { isDone, isLong, sendProgress } from "@/lib/progress";
import { holds, isOf, recordingOf, sharedAudio, tapAudio } from "@/lib/tapped-audio";
import { markViewed } from "@/lib/viewed";

const SAVE_EVERY_S = 30;
const VIEWED_S = 15;
/** Listened to so far before it counts as begun. */
const BEGUN_S = 60;
/** Longer than a slow start. */
const STUCK_MS = 20_000;
/** The current recording starts first, and only then are the next ones got. */
const AHEAD_AFTER_MS = 3000;
const AHEAD_TRACKS = 10;
/** A few words back, to find the thread again. */
const BACK_S = 5;

/** `note` says where it is from, when they are not of one folder. */
export type Track = { id: string; name: string; note?: string };
export type Queue = {
  tracks: Track[];
  /** Where each was left the last time, in seconds. */
  left?: Record<string, number>;
  /** The folder or playlist they are from. */
  from?: string;
  /** The page of the whole list; without it each recording has its own, with this after its address. */
  page?: string;
  search?: string;
};

type Listening = {
  queue: Queue | null;
  index: number;
  failed: boolean;
  playing: boolean;
  waiting: boolean;
  time: number;
  length: number;
  speed: number;
  volume: number;
  start(queue: Queue, index: number): void;
  go(index: number): void;
  toggle(): void;
  seek(to: number): void;
  setSpeed(to: number): void;
  setVolume(to: number): void;
  /** The large player, over the page; else it is the bar at the bottom. */
  open: boolean;
  setOpen(to: boolean): void;
};

const nothing = () => {};
const IDLE: Listening = {
  queue: null, index: 0, failed: false, playing: false, waiting: false, time: 0, length: 0, speed: 1, volume: 1,
  start: nothing, go: nothing, toggle: nothing, seek: nothing, setSpeed: nothing, setVolume: nothing,
  open: false, setOpen: nothing,
};
const Context = createContext(IDLE);
export const useListening = () => useContext(Context);

export const sameTracks = (a: Track[], b: Track[]) => a.length === b.length && a.every(({ id }, i) => id === b[i].id);

/** The page with the list that is playing. */
export function playerHref({ page, search, tracks }: Queue, index: number): string {
  return page ?? `/a/${encodeURIComponent(tracks[index].id)}${search ? `?${search}` : ""}`;
}

/** What is being listened to. Above the pages, so that it goes on from one to another. */
export function Listening({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const deck = useRef<ReturnType<typeof createDeck>>(null);
  const [{ queue, index, failed }, setNow] = useState({ queue: null as Queue | null, index: 0, failed: false });
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [speed, setSpeedState] = useState(1);
  const [volume, setVolumeState] = useState(1);
  const [open, setOpen] = useState(false);
  const places = useRef(new Map<string, number>());
  const saved = useRef(0);
  const track = queue?.tracks[index];

  /** Tells the server where the recording is; called often, sends seldom. */
  const keep = useCallback((id: string | undefined, now: boolean) => {
    const audio = sharedAudio();
    if (!id || !holds(id) || !Number.isFinite(audio.duration)) return;
    const { currentTime, duration } = audio;
    if (!isLong("audio", duration) || currentTime < BEGUN_S) return;
    if (Math.abs(currentTime - saved.current) < (now ? 1 : SAVE_EVERY_S)) return;
    saved.current = currentTime;
    if (isDone(currentTime, duration)) places.current.delete(id);
    else places.current.set(id, currentTime);
    void sendProgress(id, currentTime, duration);
  }, []);

  // The element is not in the markup, so its events are taken here.
  const on = useRef<Record<string, () => void>>({});
  useEffect(() => {
    const audio = sharedAudio();
    // Between a tap and its page the element already has another recording.
    const ours = (act: () => void) => () => void (track && isOf(track.id, audio.src) && act());
    on.current = {
      loadstart() {
        setTime(0);
        setLength(0);
      },
      loadedmetadata() {
        // A new file starts at the normal speed again.
        audio.playbackRate = speed;
        ours(() => deck.current?.loaded())();
      },
      durationchange: () => setLength(Number.isFinite(audio.duration) ? audio.duration : 0),
      timeupdate: ours(() => {
        deck.current?.progressed();
        setTime(audio.currentTime);
        keep(track?.id, false);
        if (!audio.paused && audio.currentTime >= VIEWED_S) markViewed(track!.id);
      }),
      play: () => setPlaying(true),
      pause() {
        setPlaying(false);
        keep(track?.id, true);
      },
      waiting() {
        setWaiting(true);
        // The rest of it is already here.
        if (track && ahead.has(track.id) && audio.src !== ahead.url(track.id)) ours(() => deck.current?.again())();
      },
      playing: () => setWaiting(false),
      ended: ours(() => deck.current?.ended()),
      error: ours(() => deck.current?.error()),
    };
  });
  useEffect(() => {
    const audio = sharedAudio();
    const pass = ({ type }: Event) => on.current[type]?.();
    const types = Object.keys(on.current);
    for (const type of types) audio.addEventListener(type, pass);
    return () => {
      for (const type of types) audio.removeEventListener(type, pass);
      audio.pause();
    };
  }, []);

  // A locked phone may leave the sound waiting for ever for the rest of a file, with no error.
  useEffect(() => {
    const audio = sharedAudio();
    let at = -1;
    let since = Date.now();
    const timer = setInterval(() => {
      if (audio.paused || audio.ended || audio.currentTime !== at) {
        at = audio.currentTime;
        since = Date.now();
      } else if (Date.now() - since > STUCK_MS) {
        since = Date.now();
        deck.current?.again();
      }
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // What comes next is got while the phone still lets it through.
  const sounding = playing && !waiting;
  useEffect(() => {
    if (!queue || !sounding) return;
    const timer = setTimeout(() => {
      const audio = sharedAudio();
      const { id } = queue.tracks[index];
      const next = queue.tracks.slice(index + 1, index + 1 + AHEAD_TRACKS).map((one) => one.id);
      const { buffered, currentTime, duration } = audio;
      let whole = audio.src === ahead.url(id) && ahead.has(id);
      for (let i = 0; i < buffered.length; i++) {
        whole ||= buffered.start(i) <= currentTime && buffered.end(i) >= duration - 1;
      }
      ahead.want(id, whole ? next : [id, ...next]);
    }, AHEAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [queue, index, sounding]);
  useEffect(() => () => ahead.want(undefined, []), []);

  // A tap on a link to a recording starts getting its sound, before its page is there.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== location.origin || "opensPlayer" in link.dataset) return;
      const id = recordingOf(link.href);
      if (!id) return;
      keep(track?.id, true);
      tapAudio(id);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [keep, track?.id]);

  // The last place, as the page is put away or left.
  useEffect(() => {
    const onHide = () => keep(track?.id, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [keep, track?.id]);

  // Not over the sound of a video.
  useEffect(() => {
    if (pathname.startsWith("/v/")) sharedAudio().pause();
  }, [pathname]);

  const start = useCallback((next: Queue, at: number) => {
    const audio = sharedAudio();
    const { id } = next.tracks[at];
    const there = holds(id);
    for (const [file, seconds] of Object.entries(next.left ?? {})) {
      if (!places.current.has(file)) places.current.set(file, seconds);
    }
    // Already being listened to: it goes on from where it is.
    const going = there && audio.currentTime > 0;
    deck.current = createDeck(
      audio,
      next.tracks.map((one) => one.id),
      ahead.url,
      (to, broken) => setNow({ queue: next, index: to, failed: broken }),
      (file) => Math.max(0, (places.current.get(file) ?? 0) - BACK_S),
    );
    deck.current.load(at, true, going ? "going" : there ? "loading" : undefined);
    if (there) setLength(Number.isFinite(audio.duration) ? audio.duration : 0);
  }, []);

  const go = useCallback((to: number) => deck.current?.load(to, true), []);
  const value = useMemo((): Listening => {
    const audio = () => sharedAudio();
    return {
      queue, index, failed, playing, waiting, time, length, speed, volume, start, go,
      toggle() {
        if (track && !holds(track.id)) go(index);
        else if (audio().paused) void audio().play().catch(() => {});
        else audio().pause();
      },
      seek(to) {
        if (!length) return;
        audio().currentTime = Math.min(Math.max(to, 0), length);
        setTime(audio().currentTime);
      },
      setSpeed(to) {
        setSpeedState(to);
        audio().playbackRate = to;
      },
      setVolume(to) {
        setVolumeState(to);
        audio().volume = to;
      },
      open,
      setOpen,
    };
  }, [queue, index, failed, playing, waiting, time, length, speed, volume, open, track, start, go]);

  // Title and previous/next on the lock screen.
  const title = track && fileTitle(track.name);
  const last = !queue || index === queue.tracks.length - 1;
  useEffect(() => {
    if (!title || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({ title });
    session.setActionHandler("previoustrack", index === 0 ? null : () => go(index - 1));
    session.setActionHandler("nexttrack", last ? null : () => go(index + 1));
    return () => {
      session.metadata = null;
      session.setActionHandler("previoustrack", null);
      session.setActionHandler("nexttrack", null);
    };
  }, [title, index, last, go]);

  return <Context value={value}>{children}</Context>;
}
