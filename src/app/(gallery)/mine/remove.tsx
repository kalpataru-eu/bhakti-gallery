"use client";

import { useActionState, useRef } from "react";
import { Icon } from "@/components/Icon";
import type { CollectionKind } from "@/lib/collections";
import { change, type Reply } from "./actions";

const NOTHING: Reply = { message: "" };

/** On the card of an album or playlist: deletes it, once asked again. */
export function RemoveButton({ id, kind, name }: { id: string; kind: CollectionKind; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reply, action, busy] = useActionState(change, NOTHING);
  const what = `${kind === "album" ? "албума" : "плейлиста"} „${name}“`;
  const label = `Изтрий ${what}`;
  return (
    <>
      <button type="button" className="bin" aria-label={label} title="Изтрий" onClick={() => dialog.current?.showModal()}>
        <Icon name="bin" />
      </button>
      <dialog ref={dialog} className="add-to" aria-label={label}>
        <h2>Да изтрия ли {what}?</h2>
        <p>Не може да се върне. Файловете в него остават в архива.</p>
        {reply.message && <p role="alert">{reply.message}</p>}
        <form action={action} className="sure">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value={kind} />
          {/* First, so that it has the focus when the question opens. */}
          <button type="button" className="soft-button" onClick={() => dialog.current?.close()}>
            Отказ
          </button>
          <button type="submit" name="remove" value="1" className="soft-button strong" disabled={busy}>
            {busy ? "Изтривам…" : "Да, изтрий"}
          </button>
        </form>
      </dialog>
    </>
  );
}
