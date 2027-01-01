/** The gallery's own route: the member is checked on every request. */
export function audioUrl(id: string): string {
  return `/api/audio/${encodeURIComponent(id)}`;
}

/** Seconds as "3:07" or "1:38:32". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds || 0));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return hours ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

export function nextTrack(ids: string[], current: string): string | null {
  const at = ids.indexOf(current);
  return at < 0 ? null : (ids[at + 1] ?? null);
}

/** Seconds of playback past a retry that show it worked. */
const RECOVERED_S = 5;

export type DeckAudio = {
  src: string;
  currentTime: number;
  readonly paused: boolean;
  readonly readyState: number;
  load(): void;
  play(): Promise<void>;
};

/**
 * One audio element working through a list. `src` changes inside the `ended`
 * event, so that a locked phone keeps playing.
 */
export function createDeck(
  audio: DeckAudio,
  ids: string[],
  url: (id: string) => string,
  onChange: (index: number, failed: boolean) => void,
  /** Where a recording was left the last time, if it was. */
  leftAt: (id: string) => number | undefined = () => undefined,
) {
  let index = 0;
  // Where the one retry started from; null while it is still unspent.
  let retriedAt: number | null = null;
  // The position to restore once the reloaded file's metadata is in.
  let resume: number | null = null;

  // A refused play leaves the controls to start it; a broken file fires `error`.
  const play = () => void audio.play().catch(() => {});

  /** `held`: the element has this file already, just asked for or being listened to. */
  function load(to: number, start: boolean, held?: "loading" | "going") {
    if (to < 0 || to >= ids.length) return;
    index = to;
    retriedAt = null;
    resume = held === "going" ? null : leftAt(ids[to]) || null;
    if (!held) audio.src = url(ids[to]);
    onChange(index, false);
    // Its metadata may have come before anyone listened for it.
    if (held && audio.readyState > 0) loaded();
    if (start) play();
  }

  function loaded() {
    if (resume !== null) audio.currentTime = resume;
    resume = null;
  }

  return {
    load,
    /** Asks for the file anew, from where it stopped; `url` may have a better copy by now. */
    again() {
      resume = audio.currentTime || resume;
      audio.src = url(ids[index]);
      play();
    },
    ended() {
      const next = nextTrack(ids, ids[index]);
      if (next !== null) load(index + 1, true);
    },
    error() {
      if (retriedAt !== null) return onChange(index, true);
      const { currentTime, paused } = audio;
      retriedAt = currentTime;
      // Before the metadata is in, the place to start from is still ahead.
      resume = currentTime || resume;
      audio.load();
      if (!paused) play();
    },
    /** `loadedmetadata`: a position set any earlier can be lost. */
    loaded,
    /** `timeupdate`. Waiting a little stops a broken spot retrying for ever. */
    progressed() {
      if (retriedAt !== null && audio.currentTime > retriedAt + RECOVERED_S) {
        retriedAt = null;
      }
    },
  };
}
