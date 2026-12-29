"use client";

import { Fragment, useActionState, useState } from "react";
import type { Person } from "@/lib/members";
import { add, change, fill, type Reply } from "./actions";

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

/** What the students' sheet knows about those in the list. */
export function FillMembers() {
  const [reply, action, busy] = useActionState(fill, NOTHING);
  return (
    <form action={action} className="change-member">
      <button type="submit" disabled={busy}>
        {busy ? "Чета файла…" : "Вземи данните от файла с учениците"}
      </button>
      <span role={reply.failed ? "alert" : "status"}>{reply.message}</span>
    </form>
  );
}

const DETAILS = [
  ["civil_name", "Име, фамилия"],
  ["home", "Местоживеене"],
  ["initiated", "Посвещение"],
  ["second_initiation", "Бр. посвещение"],
  ["shiksha", "Шикша"],
  ["service", "Служене"],
  ["work", "Материални дейности"],
] as const;

/** The day alone; the cell also names the place and the teacher. */
const day = (text: string | null) => /\d{1,2}\.\d{1,2}\.\d{4}/.exec(text ?? "")?.[0];

/** Each number in the cell as a link that calls it; the sheet drops the leading zero of some. */
function Phones({ text }: { text: string }) {
  return text.split(/([,/;])/).map((part, i) => {
    const number = part.replace(/[^\d+]/g, "").replace(/^(?=[89]\d{8}$)/, "0");
    return /^\+?\d{9,15}$/.test(number) ? (
      <a key={i} className="link" href={`tel:${number}`}>
        {part.trim()}
      </a>
    ) : (
      <Fragment key={i}>{part} </Fragment>
    );
  });
}

/** A square of 256 points: enough for the circle, and small to send. */
async function shrink(file: File): Promise<File> {
  const side = 256;
  const picture = await createImageBitmap(file);
  const from = Math.min(picture.width, picture.height);
  const left = (picture.width - from) / 2;
  const top = (picture.height - from) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  canvas.getContext("2d")!.drawImage(picture, left, top, from, from, 0, 0, side, side);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  return new File([blob!], "photo.jpg", { type: "image/jpeg" });
}

type Props = {
  person: Person;
  me: boolean;
  /** Whom this person can be joined with. */
  others: { email: string; label: string }[];
};

/** One person with what can be done beside the addresses; removing asks once more. */
export function Member({ person, me, others }: Props) {
  const { id, emails, name, admin, active, photo } = person;
  const [open, setOpen] = useState(false);
  const [doing, setDoing] = useState<"name" | "join" | "remove" | null>(null);
  const [reply, action, busy] = useActionState(async (last: Reply, form: FormData) => {
    const picture = form.get("photo");
    if (picture instanceof File && picture.size) {
      try {
        form.set("photo", await shrink(picture));
      } catch {
        return { message: "Тази снимка не се отваря. Опитайте с JPG или PNG.", failed: true };
      }
    }
    const answer = await change(last, form);
    if (!answer.failed) setDoing(null);
    return answer;
  }, NOTHING);
  const who = name ?? emails[0];
  const known = DETAILS.filter(([field]) => person[field]);
  const initiated = day(person.initiated);
  const cancel = (
    <button type="button" onClick={() => setDoing(null)}>
      Отказ
    </button>
  );

  return (
    <>
      <div className="who">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- for admins only, never through a shared cache
          <img className="face" src={`/api/person/${id}`} alt="" loading="lazy" width={44} height={44} />
        ) : (
          <span className="face" aria-hidden="true">
            {who[0].toUpperCase()}
          </span>
        )}
        {name &&
          (known.length ? (
            <button type="button" className="member-name" aria-expanded={open} onClick={() => setOpen(!open)}>
              {name}
            </button>
          ) : (
            <span className="member-name">{name}</span>
          ))}
        {emails.map((email) => (
          <form key={email} action={action} className="address">
            <span className={name ? "email" : undefined}>{email}</span>
            {emails.length > 1 && (
              <>
                <input type="hidden" name="email" value={email} />
                <button type="submit" name="what" value="split" disabled={busy} aria-label={`Отдели ${email}`}>
                  отдели
                </button>
              </>
            )}
          </form>
        ))}
        {admin ? <strong>админ</strong> : <span className="role">ученик</span>}
        {!active && <span className="stopped">достъпът е спрян</span>}
      </div>
      {(person.phone || person.birthday || initiated) && (
        <p className="contact">
          {person.phone && (
            <span>
              Телефон: <Phones text={person.phone} />
            </span>
          )}
          {person.birthday && <span>Рожден ден: {person.birthday}</span>}
          {initiated && <span>Посвещение: {initiated}</span>}
        </p>
      )}
      <form action={action} className="change-member">
        <input type="hidden" name="email" value={emails[0]} />
        {/* Without keys React would turn the button being pressed into the one
            that takes its place, and that press would act. */}
        {doing === "name" && (
          <Fragment key="name">
            <input name="name" aria-label={`Име на ${who}`} maxLength={100} autoComplete="off" placeholder="Име" autoFocus defaultValue={name ?? ""} />
            <label>
              Снимка <input name="photo" type="file" accept="image/*" />
            </label>
            {/* Enter presses the first submit button. */}
            <button type="submit" name="what" value="name" disabled={busy} className="strong">
              {busy ? "Записвам…" : "Запази"}
            </button>
            {cancel}
          </Fragment>
        )}
        {doing === "join" && (
          <Fragment key="join">
            <select name="other" aria-label={`С кого да обединя ${who}`} required defaultValue="">
              <option value="" disabled>
                Същият човек е и…
              </option>
              {others.map(({ email, label }) => (
                <option key={email} value={email}>
                  {label}
                </option>
              ))}
            </select>
            <button type="submit" name="what" value="join" disabled={busy} className="strong">
              Обедини
            </button>
            {cancel}
          </Fragment>
        )}
        {doing === "remove" && (
          <Fragment key="remove">
            <span>{emails.length > 1 ? "Да махна ли достъпа на всички имейли?" : "Да махна ли достъпа?"}</span>
            {/* First, so that a double tap lands here. */}
            {cancel}
            <button type="submit" name="what" value="remove" disabled={busy} className="strong">
              Да, махни
            </button>
          </Fragment>
        )}
        {!doing && (
          <Fragment key="choose">
            <button type="button" onClick={() => setDoing("name")}>
              {name ? "Промени" : "Добави име"}
            </button>
            {others.length > 0 && (
              <button type="button" onClick={() => setDoing("join")}>
                Обедини
              </button>
            )}
            {!me && (
              <>
                <button type="submit" name="what" value={admin ? "user" : "admin"} disabled={busy}>
                  {admin ? "Направи ученик" : "Направи админ"}
                </button>
                <button type="submit" name="what" value={active ? "stop" : "start"} disabled={busy}>
                  {active ? "Спри достъпа" : "Пусни достъпа"}
                </button>
                <button type="button" onClick={() => setDoing("remove")}>
                  Махни
                </button>
              </>
            )}
          </Fragment>
        )}
      </form>
      {reply.message && <p role="alert">{reply.message}</p>}
      {open && (
        <dl>
          {known.map(([field, label]) => (
            <Fragment key={field}>
              <dt>{label}</dt>
              <dd>{person[field]}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </>
  );
}
