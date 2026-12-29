"use client";

import { useActionState } from "react";
import type { CollectionKind } from "@/lib/collections";
import { create, type Reply } from "./actions";

const NOTHING: Reply = { message: "" };

export function CreateForm({ kind }: { kind: CollectionKind }) {
  const [reply, action, busy] = useActionState(create, NOTHING);
  const id = `new-${kind}`;
  return (
    <form action={action} className="add-member">
      <input type="hidden" name="kind" value={kind} />
      <label htmlFor={id}>{kind === "album" ? "Нов албум" : "Нов плейлист"}</label>
      <div>
        <input id={id} name="name" maxLength={100} autoComplete="off" required placeholder="Име" />
        <button type="submit" disabled={busy}>
          {busy ? "Създавам…" : "Създай"}
        </button>
      </div>
      {reply.message && <p role="alert">{reply.message}</p>}
    </form>
  );
}
