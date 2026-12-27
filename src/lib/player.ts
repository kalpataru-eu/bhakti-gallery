/**
 * Google serves the bytes to the browser. The key is restricted by referrer,
 * so hand it only to a page a member has opened.
 */
export function audioUrl(id: string, key: string): string {
  return `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(key)}`;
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
) {
  let index = 0;
  // Where the one retry started from; null while it is still unspent.
  let retriedAt: number | null = null;
  // The position to restore once the reloaded file's metadata is in.
  let resume: number | null = null;

  // A refused play leaves the controls to start it; a broken file fires `error`.
  const play = () => void audio.play().catch(() => {});

  function load(to: number, start: boolean) {
    if (to < 0 || to >= ids.length) return;
    index = to;
    retriedAt = null;
    resume = null;
    audio.src = url(ids[to]);
    onChange(index, false);
    if (start) play();
  }

  return {
    load,
    ended() {
      const next = nextTrack(ids, ids[index]);
      if (next !== null) load(index + 1, true);
    },
    error() {
      if (retriedAt !== null) return onChange(index, true);
      const { currentTime, paused } = audio;
      retriedAt = resume = currentTime;
      audio.load();
      if (!paused) play();
    },
    /** `loadedmetadata`: a position set any earlier can be lost. */
    loaded() {
      if (resume !== null) audio.currentTime = resume;
      resume = null;
    },
    /** `timeupdate`. Waiting a little stops a broken spot retrying for ever. */
    progressed() {
      if (retriedAt !== null && audio.currentTime > retriedAt + RECOVERED_S) {
        retriedAt = null;
      }
    },
  };
}
