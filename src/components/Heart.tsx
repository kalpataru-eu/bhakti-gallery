"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { favorite } from "@/app/(gallery)/mine/actions";
import { Icon } from "./Icon";

type Props = { what: "folder" | "collection"; id: string; name: string; on: boolean };

/** Keeps a folder, album or playlist among the favourites, also shown on the start page. */
export function Heart({ what, id, name, on }: Props) {
  const router = useRouter();
  const [shown, show] = useOptimistic(on);
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      className="heart"
      aria-pressed={shown}
      aria-label={`Любими: ${name}`}
      title={shown ? "Махни от любимите" : "Добави в любими"}
      disabled={busy}
      onClick={() =>
        start(async () => {
          show(!shown);
          // If it was not written, the heart goes back to what it was.
          const done = await favorite(what, id, !shown).catch(() => false);
          if (done) router.refresh();
        })
      }
    >
      <Icon name="heart" />
    </button>
  );
}
