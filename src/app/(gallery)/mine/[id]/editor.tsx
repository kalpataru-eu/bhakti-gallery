"use client";

import { useActionState, useState } from "react";
import { Thumb } from "@/components/Cards";
import { Icon } from "@/components/Icon";
import type { CollectionKind } from "@/lib/collections";
import { fileTitle, type MediaKind } from "@/lib/drive/types";
import { change, type Reply } from "../actions";

const NOTHING: Reply = { message: "" };
type Props = { id: string; kind: CollectionKind; name: string; files: { id: string; name: string; kind: MediaKind; note?: string }[] };

/** The name, the order and what is in it. Nothing here touches the archive. */
export function Editor({ id, kind, name, files }: Props) {
  const [reply, action, busy] = useActionState(change, NOTHING);
  const [asking, setAsking] = useState(false);
  const what = kind === "album" ? "албума" : "плейлиста";
  return (
    <>
      <form action={action} className="add-member">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="rename" value="1" />
        <label htmlFor="collection-name">Име</label>
        <div>
          <input key={name} id="collection-name" name="name" maxLength={100} autoComplete="off" required defaultValue={name} />
          <button type="submit" disabled={busy}>
            Запази
          </button>
        </div>
      </form>
      <p role={reply.failed ? "alert" : "status"}>{reply.message}</p>
      <form action={action} aria-busy={busy}>
        <input type="hidden" name="id" value={id} />
        <ol className="arrange">
          {files.map((file, i) => {
            const title = fileTitle(file.name);
            return (
              <li key={file.id}>
                <span className="cover">
                  <Icon name={file.kind} />
                  {file.kind !== "audio" && <Thumb id={file.id} />}
                </span>
                <span className="name">
                  {title}
                  {file.note && <small>{file.note}</small>}
                </span>
                <button type="submit" name="swap" value={`${file.id} ${files[i - 1]?.id}`} disabled={busy || !i} aria-label={`Нагоре: ${title}`}>
                  <Icon name="up" />
                </button>
                <button
                  type="submit"
                  name="swap"
                  value={`${file.id} ${files[i + 1]?.id}`}
                  disabled={busy || i === files.length - 1}
                  aria-label={`Надолу: ${title}`}
                >
                  <Icon name="down" />
                </button>
                <button type="submit" name="drop" value={file.id} disabled={busy} aria-label={`Махни от ${what}: ${title}`}>
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ol>
      </form>
      <form action={action} className="change-member">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value={kind} />
        {asking ? (
          <>
            <span>Да изтрия ли {what}? Файловете остават в архива.</span>
            {/* First, so that a double tap lands here. */}
            <button key="no" type="button" onClick={() => setAsking(false)}>
              Отказ
            </button>
            <button key="yes" type="submit" name="remove" value="1" disabled={busy} className="strong">
              Да, изтрий
            </button>
          </>
        ) : (
          <button key="ask" type="button" onClick={() => setAsking(true)}>
            Изтрий {what}
          </button>
        )}
      </form>
    </>
  );
}
