"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addFiles, choices, type Choice, type Reply } from "@/app/(gallery)/mine/actions";
import type { CollectionKind } from "@/lib/collections";
import { Icon } from "./Icon";

const WORDS = {
  album: { add: "Добави в албум", fresh: "Нов албум" },
  playlist: { add: "Добави в плейлист", fresh: "Нов плейлист" },
};
const FAILED: Reply = { message: "Няма връзка. Опитайте отново.", failed: true };

type Props = { kind: CollectionKind; files: string[] };

/** Asks where to put the files. Shown for as long as it is rendered. */
export function AddDialog({ kind, files, onClose }: Props & { onClose: (added: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [own, setOwn] = useState<Choice[] | "failed" | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);
  const [name, setName] = useState("");
  const [busy, start] = useTransition();
  const words = WORDS[kind];
  const added = !!reply && !reply.failed;

  useEffect(() => {
    dialog.current?.showModal();
    let here = true;
    choices(kind)
      .catch(() => null)
      .then((found) => here && setOwn(found ?? "failed"));
    return () => {
      here = false;
    };
  }, [kind]);

  const add = (to: { id?: string; name?: string }) =>
    start(async () => setReply(await addFiles(kind, files, to).catch(() => FAILED)));

  return (
    <dialog ref={dialog} className="add-to" aria-label={words.add} onClose={() => onClose(added)}>
      <h2>
        {words.add}
        {files.length > 1 && <span className="number"> {files.length}</span>}
      </h2>
      {reply && <p role={reply.failed ? "alert" : "status"}>{reply.message}</p>}
      {!added && (
        <>
          {!own && <span className="ring" role="status" aria-label="Зарежда" />}
          {own === "failed" && <p role="alert">Списъците не се заредиха. Опитайте отново след малко.</p>}
          {Array.isArray(own) && own.length > 0 && (
            <ul>
              {own.map(({ id, name, count }) => (
                <li key={id}>
                  <button type="button" disabled={busy} onClick={() => add({ id })}>
                    <Icon name={kind === "album" ? "photo" : "audio"} />
                    <span className="name">{name}</span>
                    <span className="number">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="add-member"
            onSubmit={(event) => {
              event.preventDefault();
              add({ name });
            }}
          >
            <label htmlFor="add-to-name">{words.fresh}</label>
            <div>
              <input
                id="add-to-name"
                maxLength={100}
                autoComplete="off"
                required
                placeholder="Име"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit" disabled={busy}>
                {busy ? "Записвам…" : "Създай"}
              </button>
            </div>
          </form>
        </>
      )}
      <button type="button" className="soft-button" onClick={() => dialog.current?.close()}>
        {added ? "Готово" : "Отказ"}
      </button>
    </dialog>
  );
}

export function AddButton({ kind, files, label = WORDS[kind].add }: Props & { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="soft-button" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        {label}
      </button>
      {open && <AddDialog kind={kind} files={files} onClose={() => setOpen(false)} />}
    </>
  );
}
