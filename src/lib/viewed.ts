/** Files opened since the last report; `Pulse` sends them. Runs in the browser. */
const waiting = new Set<string>();
const KEY = "viewed";

/** Counts a file once in each tab, however many times it is gone back to. */
export function markViewed(id: string) {
  try {
    const seen: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    const known = Array.isArray(seen) ? seen : [];
    if (known.includes(id)) return;
    sessionStorage.setItem(KEY, JSON.stringify([...known, id].slice(-2000)));
  } catch {
    // Storage is switched off: it is counted each time.
  }
  waiting.add(id);
}

export function takeViewed(): string[] {
  const all = [...waiting];
  waiting.clear();
  return all;
}
