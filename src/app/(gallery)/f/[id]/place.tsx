"use client";

import { useActionState } from "react";
import { savePlace, type Reply } from "./actions";

const NOTHING: Reply = { message: "" };

/** For admins: where the photos of this folder were taken. */
export function PlaceForm({ folder, own, above }: { folder: string; own?: string; above?: string }) {
  const [reply, action, busy] = useActionState(savePlace, NOTHING);
  return (
    <details className="place">
      <summary>
        Място на снимките: {own ?? above ?? "не е записано"}
        {!own && above && <small> (от горната папка)</small>}
      </summary>
      <form action={action} className="add-member">
        <input type="hidden" name="folder" value={folder} />
        <label htmlFor="place">Място за всички снимки в тази папка</label>
        <div>
          <input
            // What was saved comes back as the new starting value.
            key={own}
            id="place"
            name="place"
            maxLength={100}
            autoComplete="off"
            defaultValue={own}
            placeholder={above ?? "Град, държава"}
          />
          <button type="submit" disabled={busy}>
            {busy ? "Записвам…" : "Запази"}
          </button>
        </div>
        <p role={reply.failed ? "alert" : "status"}>{reply.message}</p>
      </form>
    </details>
  );
}
