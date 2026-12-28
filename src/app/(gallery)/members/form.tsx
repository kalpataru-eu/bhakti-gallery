"use client";

import { Fragment, useActionState, useState } from "react";
import { add, change, type Reply } from "./actions";

const NOTHING: Reply = { message: "" };

export function AddMember() {
  const [reply, action, busy] = useActionState(add, NOTHING);
  return (
    <form action={action} className="add-member">
      <label htmlFor="member-email">Нов имейл</label>
      <div>
        <input id="member-email" name="email" type="email" autoComplete="off" required defaultValue={reply.email} />
        <button type="submit" disabled={busy}>
          {busy ? "Добавям…" : "Добави"}
        </button>
      </div>
      <p role={reply.failed ? "alert" : "status"}>{reply.message}</p>
    </form>
  );
}

/** What can be done with one person; removing asks once more. */
export function ChangeMember({ email, admin }: { email: string; admin: boolean }) {
  const [reply, action, busy] = useActionState(change, NOTHING);
  const [sure, setSure] = useState(false);
  return (
    <form action={action} className="change-member">
      <input type="hidden" name="email" value={email} />
      {/* Without keys React would turn the button being pressed into "Да, махни", and that press would remove. */}
      {sure ? (
        <Fragment key="sure">
          <span>Да махна ли достъпа?</span>
          {/* First, so that a double tap lands here. */}
          <button type="button" onClick={() => setSure(false)}>
            Отказ
          </button>
          <button type="submit" name="what" value="remove" disabled={busy} className="strong">
            Да, махни
          </button>
        </Fragment>
      ) : (
        <Fragment key="choose">
          <button type="submit" name="what" value={admin ? "user" : "admin"} disabled={busy}>
            {admin ? "Направи потребител" : "Направи админ"}
          </button>
          <button type="button" onClick={() => setSure(true)}>
            Махни от списъка
          </button>
        </Fragment>
      )}
      {reply.message && <p role="alert">{reply.message}</p>}
    </form>
  );
}
