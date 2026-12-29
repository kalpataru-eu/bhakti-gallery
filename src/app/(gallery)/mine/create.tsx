"use client";

import { useActionState, useRef } from "react";
import { Icon } from "@/components/Icon";
import type { CollectionKind } from "@/lib/collections";
import { create, type Reply } from "./actions";

const NOTHING: Reply = { message: "" };

/** The last of the cards: an empty one, which asks for a name. */
export function CreateCard({ kind }: { kind: CollectionKind }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reply, action, busy] = useActionState(create, NOTHING);
  const title = kind === "album" ? "Нов албум" : "Нов плейлист";
  return (
    <>
      <button type="button" className="card-link new-card" onClick={() => dialog.current?.showModal()}>
        <span className="cover">
          <Icon name="plus" />
        </span>
        <span className="name">{title}</span>
      </button>
      <dialog ref={dialog} className="add-to" aria-label={title}>
        <form action={action} className="add-member">
          <input type="hidden" name="kind" value={kind} />
          <label htmlFor="new-name">{title}</label>
          <div>
            <input id="new-name" name="name" maxLength={100} autoComplete="off" required placeholder="Име" />
            <button type="submit" disabled={busy}>
              {busy ? "Създавам…" : "Създай"}
            </button>
          </div>
          {reply.message && <p role="alert">{reply.message}</p>}
        </form>
        <button type="button" className="soft-button" onClick={() => dialog.current?.close()}>
          Отказ
        </button>
      </dialog>
    </>
  );
}
