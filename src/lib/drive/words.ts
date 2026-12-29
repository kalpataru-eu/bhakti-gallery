/**
 * Finds a word in the names of the archive in its other forms ("вяра",
 * "вярата"), in the other alphabet ("Кришна", "Krishna", "Kṛṣṇa") and, if there
 * is nothing like it, with a slip of the finger.
 */

export const plain = (text: string) => text.normalize("NFC").toLocaleLowerCase("bg");

const LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "q", ш: "s", щ: "st",
  ъ: "a", ь: "", ю: "iu", я: "ia", ы: "i", э: "e", ё: "e",
};

/** How a word sounds, whichever alphabet it is in and however its sounds were spelled. */
export function soundOf(word: string): string {
  const text = plain(word)
    .replace(/дж/g, "j")
    .replace(/[qc]h?/g, (found) => (found.endsWith("h") ? "ч" : "k"))
    .replace(/tч/g, "ч")
    .replace(/ṛ/g, "ri")
    .replace(/[а-яёѝ]/g, (letter) => LATIN[letter] ?? "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/dzh|zh|dj/g, "j")
    .replace(/tz/g, "ts")
    .replace(/w/g, "v")
    .replace(/x/g, "ks")
    .replace(/y/g, "i")
    // "sh" and "s", "bh" and "b" are one: they are mixed in the names themselves.
    .replace(/([bdgjkpqst])h/g, "$1");
  return text.length > 3 ? text.replace(/(.)\1+/g, "$1") : text;
}

/** The word without its article and ending. At least three letters always stay. */
export function stemOf(word: string): string {
  let text = plain(word);
  const cut = (ending: RegExp, least = 3) => {
    const shorter = text.replace(ending, "");
    if (shorter.length >= least) text = shorter;
  };
  if (/[а-я]/.test(text)) {
    cut(/(?:ът|ят)$/);
    cut(/(?:та|то|те)$/, 4);
    cut(/ове$/);
  } else {
    cut(/s$/, 4);
  }
  cut(/[аеиоуяюaeiouy]+$/);
  return soundOf(text);
}

/** Letters to change, add, drop or swap to get from one to the other; more than `most` is not counted. */
export function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > most) return most + 1;
    [before, row] = [row, next];
  }
  return row[b.length];
}

const lettersOf = (text: string) => text.match(/\p{L}+/gu) ?? [];

// Said between the words that matter; asked for alone, they are looked for.
const SMALL = new Set("а и в във на за от с със по до не се е как the a of and in on to".split(" "));

/** What was typed, word by word: "„Гита-курс“, 18.66" is three words. */
export function splitWords(text: string): string[] {
  const all = plain(text)
    .replace(/(?<=\p{L})[-–—](?=\p{L})/gu, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
  const main = all.filter((word) => !SMALL.has(word));
  return main.length ? main : all;
}

export type Matcher = {
  matches: (text: string) => boolean;
  /** Shown instead of a word that is nowhere in the names. */
  instead?: string;
};

/** Every different word of the names, with its sound and stem worked out once. */
export function createVocabulary(names: Iterable<string>) {
  const known = new Map<string, { sound: string; stem: string; count: number }>();
  const texts = new Map<string, string[]>();
  for (const name of names) {
    const words = lettersOf(plain(name));
    texts.set(name, words);
    for (const word of words) {
      const entry = known.get(word);
      if (entry) entry.count++;
      else known.set(word, { sound: soundOf(word), stem: stemOf(word), count: 1 });
    }
  }

  return function matcher(word: string): Matcher {
    const typed = (name: string) => plain(name).includes(word);
    // A date or a verse number is looked for as it is.
    if (!/^\p{L}+$/u.test(word)) return { matches: typed };
    const sound = soundOf(word);
    const stem = stemOf(word);
    const like = new Set<string>();
    for (const [one, entry] of known) {
      const same = entry.stem === stem || (sound.length >= 4 ? entry.sound.includes(sound) : entry.sound === sound);
      if (same || one.includes(word)) like.add(one);
    }
    let instead: string | undefined;
    if (!like.size && stem.length >= 4) {
      const most = stem.length >= 8 ? 2 : 1;
      let least = most;
      let near: string[] = [];
      for (const [one, entry] of known) {
        // The first letter is seldom wrong, and it keeps chance likenesses out.
        if (entry.stem[0] !== stem[0]) continue;
        const far = distance(stem, entry.stem, least);
        if (far > least) continue;
        if (far < least) near = [];
        least = far;
        near.push(one);
      }
      // The form nearest to what was typed, in the same alphabet, comes first.
      const cyrillic = /[а-я]/.test(word);
      const rank = new Map(
        near.map((one) => [one, distance(word, one, 20) + (/[а-я]/.test(one) === cyrillic ? 0 : 20)]),
      );
      near.sort((a, b) => rank.get(a)! - rank.get(b)! || known.get(b)!.count - known.get(a)!.count);
      // One word in its forms, not everything that happens to be as near.
      const best = near[0] && known.get(near[0])!.stem;
      for (const one of near) if (known.get(one)!.stem === best) like.add(one);
      instead = near[0];
    }
    return { matches: (name) => (texts.get(name) ?? lettersOf(plain(name))).some((one) => like.has(one)), instead };
  };
}
