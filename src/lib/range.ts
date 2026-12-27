/**
 * The most one ranged answer holds, so that it ends well within the function's
 * time limit. A 206 may hold less than was asked (RFC 9110 15.3.7); the player
 * reads `Content-Range` and asks for the rest.
 */
export const CHUNK = 4 * 1024 * 1024;

export type ByteRange = { start: number; end: number };

/** null: send the whole file. */
export function parseRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  // No range, or a unit we do not know, which is to be ignored.
  const spec = header && /^bytes=(.*)$/i.exec(header.trim())?.[1];
  if (spec === null || spec === undefined) return null;
  // One range only: a media element never asks for several.
  const match = /^\s*(\d*)-(\d*)\s*$/.exec(spec);
  if (!match || (!match[1] && !match[2])) return "unsatisfiable";

  let start: number;
  let end = size - 1;
  if (match[1]) {
    start = Number(match[1]);
    if (match[2]) {
      if (Number(match[2]) < start) return "unsatisfiable";
      end = Math.min(end, Number(match[2]));
    }
  } else {
    const suffix = Number(match[2]);
    if (suffix === 0) return "unsatisfiable";
    start = Math.max(size - suffix, 0);
  }
  if (start >= size) return "unsatisfiable";
  return { start, end: Math.min(end, start + CHUNK - 1) };
}
