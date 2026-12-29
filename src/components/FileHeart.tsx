"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { favorite } from "@/app/(gallery)/mine/actions";
import { Icon } from "./Icon";

/**
 * Hearts of files are on many cards of many pages, so they are read once for
 * the tab and shared, instead of every page asking for them.
 */
let loved: ReadonlySet<string> | null = null;
let asked = false;
const listeners = new Set<() => void>();

function change(next: ReadonlySet<string>) {
  loved = next;
  for (const changed of listeners) changed();
}

function subscribe(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

async function load() {
  if (asked) return;
  asked = true;
  try {
    const response = await fetch("/api/favorites");
    if (!response.ok) throw new Error();
    change(new Set((await response.json()) as string[]));
  } catch {
    // Without them there are no hearts; the next page tries again.
    asked = false;
  }
}

type Props = { id: string; name: string };

/** Keeps one photo, video or recording among the favourites. */
export function FileHeart(props: Props) {
  const all = useSyncExternalStore(subscribe, () => loved, () => null);
  useEffect(() => void load(), []);
  return all && <Button {...props} on={all.has(props.id)} />;
}

function Button({ id, name, on }: Props & { on: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  async function press() {
    const turn = (to: boolean) => {
      const next = new Set(loved);
      if (to) next.add(id);
      else next.delete(id);
      change(next);
    };
    setBusy(true);
    turn(!on);
    const done = await favorite("file", id, !on).catch(() => false);
    if (!done) turn(on);
    // Only where they are listed: elsewhere a recording may be playing.
    else if (pathname === "/" || pathname === "/mine") router.refresh();
    setBusy(false);
  }

  return (
    <button
      type="button"
      className="heart"
      aria-pressed={on}
      aria-label={`Любими: ${name}`}
      title={on ? "Махни от любимите" : "Добави в любими"}
      disabled={busy}
      onClick={press}
    >
      <Icon name="heart" />
    </button>
  );
}
