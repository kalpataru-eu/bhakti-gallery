"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { addFiles } from "@/app/(gallery)/mine/actions";
import type { CollectionKind } from "@/lib/collections";
import { allPicked, orNone, parsePicking, toggled, toggledAll, type Picking } from "@/lib/picking";
import { AddDialog } from "./AddTo";
import { Icon } from "./Icon";

const KEY = "picking";
const listeners = new Set<() => void>();
// undefined: not read from this tab's storage yet.
let now: Picking | null | undefined;

function read(): Picking | null {
  if (now === undefined) {
    try {
      now = parsePicking(sessionStorage.getItem(KEY));
    } catch {
      now = null;
    }
  }
  return now;
}

export function setPicking(next: Picking | null) {
  now = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is switched off or full: the choice lasts until the page is reloaded.
  }
  for (const changed of listeners) changed();
}

function subscribe(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

/** What is being chosen now, if it is of this kind. */
export function usePicking(kind?: CollectionKind): Picking | null {
  const picking = useSyncExternalStore(subscribe, read, () => null);
  return picking && (!kind || picking.kind === kind) ? picking : null;
}

/** On the page of an album or playlist: go through the archive and choose what to put in it. */
export function FillButton({ kind, id, name, have }: { kind: CollectionKind; id: string; name: string; have: string[] }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="soft-button strong"
      onClick={() => {
        setPicking({ kind, to: { id, name }, have, files: [] });
        router.push("/");
      }}
    >
      <Icon name="plus" />
      {kind === "album" ? "Добави снимки и видеа" : "Добави записи"}
    </button>
  );
}

/** The tick beside a file, there only while files of its kind are being chosen. */
export function PickButton({ kind, id, title }: { kind: CollectionKind; id: string; title: string }) {
  const picking = usePicking(kind);
  if (!picking) return null;
  const there = picking.have.includes(id);
  return (
    <button
      type="button"
      className="pick"
      aria-pressed={there || picking.files.includes(id)}
      aria-label={there ? `Вече е добавено: ${title}` : `Избери: ${title}`}
      disabled={there}
      onClick={() => setPicking(toggled(picking, id))}
    />
  );
}

/** The tick beside a day: all its photos, or none. */
export function PickDay({ files, title }: { files: string[]; title: string }) {
  const any = usePicking();
  const picking = usePicking("album");
  if (any && !picking) return null;
  return (
    <button
      type="button"
      className="tick"
      aria-pressed={!!picking && allPicked(picking, files)}
      aria-label={`Избери всички снимки: ${title}`}
      onClick={() => setPicking(orNone(toggledAll(picking ?? { kind: "album", have: [], files: [] }, files)))}
    />
  );
}

/** The plus beside the choice of view: starts choosing for an album or a playlist. */
export function StartPicking({ kind = "album" }: { kind?: CollectionKind }) {
  const picking = usePicking();
  const what = kind === "album" ? "албум" : "плейлист";
  return (
    <div role="group" className="apart" aria-label={what === "албум" ? "Албум" : "Плейлист"}>
      <button
        type="button"
        className="start-album"
        data-kind={kind}
        title={`Направи си ${what}`}
        aria-label={`Направи си ${what}`}
        disabled={!!picking}
        onClick={() => setPicking({ kind, have: [], files: [] })}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** Starts choosing; while it goes on, takes the whole list. `what` is "снимки", "видеа" or "записи". */
export function PickAll({ kind, files, what }: { kind: CollectionKind; files: string[]; what: string }) {
  const any = usePicking();
  const picking = usePicking(kind);
  if (any && !picking) return null;
  return (
    <div className={picking ? "choose" : "choose begin"} data-kind={kind}>
      <button
        type="button"
        className="soft-button"
        onClick={() => setPicking(picking ? toggledAll(picking, files) : { kind, have: [], files: [] })}
      >
        {!picking && <Icon name="plus" />}
        {!picking ? `Направи си ${kind === "album" ? "албум" : "плейлист"}` : allPicked(picking, files) ? `Махни избраните ${what}` : `Избери всички ${what} тук`}
      </button>
    </div>
  );
}

/** Stays in sight on every page until what was chosen is added or given up. */
export function PickingBar() {
  const router = useRouter();
  const picking = usePicking();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, start] = useTransition();
  if (!picking) return null;
  const { kind, to, files } = picking;

  function stop() {
    setPicking(null);
    setProblem("");
  }

  const add = () => {
    if (!to) return setAsking(true);
    start(async () => {
      const reply = await addFiles(kind, files, { id: to.id }).catch(() => null);
      if (!reply || reply.failed) return setProblem(reply?.message || "Няма връзка. Опитайте отново.");
      stop();
      router.push(`/mine/${to.id}`);
    });
  };

  return (
    <section className="picking" aria-label="Избиране">
      <p>
        {to && <strong>{to.name}</strong>}
        <span role="status">
          {files.length ? `Избрани: ${files.length}` : `Отворете папка и отбележете ${kind === "album" ? "снимки или видеа" : "записи"}`}
        </span>
      </p>
      {problem && <p role="alert">{problem}</p>}
      <button type="button" className="soft-button strong" disabled={busy || !files.length} onClick={add}>
        <Icon name="plus" />
        {busy ? "Записвам…" : to ? "Добави" : kind === "album" ? "Добави в албум" : "Добави в плейлист"}
      </button>
      <button type="button" className="soft-button" disabled={busy} onClick={stop}>
        Отказ
      </button>
      {asking && (
        <AddDialog
          kind={kind}
          files={files}
          onClose={(added) => {
            setAsking(false);
            if (added) stop();
          }}
        />
      )}
    </section>
  );
}
