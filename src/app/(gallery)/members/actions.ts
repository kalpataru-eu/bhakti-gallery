"use server";

import { revalidatePath } from "next/cache";
import {
  addMember,
  fillMembers,
  joinMembers,
  removeMember,
  renameMember,
  setActive,
  setMemberPhoto,
  setRole,
  splitMember,
} from "@/lib/auth";
import { requireAdmin } from "@/lib/member";
import { pictureType } from "@/lib/students";

export type Reply = { message: string; failed?: boolean; email?: string };

// Latin only: a Cyrillic letter that looks the same would never sign in.
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function failure(error: unknown): Reply {
  // The message can quote the address.
  console.error("members: could not save", error instanceof Error ? error.name : typeof error);
  return { message: "Промяната не е записана. Опитайте отново след малко.", failed: true };
}
const REFUSED: Reply = { message: "Вече нямате права на админ.", failed: true };

// Anyone can post to an action, so each one checks the sender itself.

export async function add(_: Reply, form: FormData): Promise<Reply> {
  const admin = await requireAdmin();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) {
    return { message: "Това не е валиден имейл. Проверете дали е изписан на латиница.", failed: true, email };
  }
  try {
    const result = await addMember(admin.email, email);
    if (result === "refused") return REFUSED;
    if (result === "same") return { message: `${email} вече е в списъка.` };
  } catch (error) {
    return { ...failure(error), email };
  }
  revalidatePath("/members");
  return { message: `${email} е добавен. Достъпът започва до 5 минути.` };
}

/** What is done to one person, named by any of their addresses. */
export async function change(_: Reply, form: FormData): Promise<Reply> {
  const { email: by } = await requireAdmin();
  const field = (name: string) => String(form.get(name) ?? "");
  const email = field("email");
  const what = field("what");
  const name = field("name").replace(/\s+/g, " ").trim();
  if (name.length > 100) return { message: "Най-много 100 знака.", failed: true };
  try {
    let result;
    if (what === "admin" || what === "user") result = await setRole(by, email, what);
    else if (what === "stop" || what === "start") result = await setActive(by, email, what === "start");
    else if (what === "remove") result = await removeMember(by, email);
    else if (what === "name") {
      const photo = form.get("photo");
      const bytes = photo instanceof File && photo.size ? Buffer.from(await photo.arrayBuffer()) : null;
      if (bytes && (bytes.length > 500_000 || !pictureType(bytes))) {
        return { message: "Снимката не е записана: трябва да е JPG или PNG.", failed: true };
      }
      result = await renameMember(by, email, name);
      if (bytes && result !== "refused") result = await setMemberPhoto(by, email, bytes);
    }
    else if (what === "join") result = await joinMembers(by, email, field("other"));
    else if (what === "split") result = await splitMember(by, email);
    else return { message: "", failed: true };
    if (result === "refused") return REFUSED;
    if (what === "join" && result === "same") {
      return { message: "Не са обединени: двата имейла трябва да са с еднаква роля и еднакъв достъп.", failed: true };
    }
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/members");
  return { message: "" };
}

/** Takes what the students' sheet says about the members, without touching what is already here. */
export async function fill(): Promise<Reply> {
  const admin = await requireAdmin();
  try {
    const found = await fillMembers(admin.email);
    revalidatePath("/members");
    return { message: `Готово: намерени са ${found} души.` };
  } catch (error) {
    console.error("members: could not read the students", error instanceof Error ? error.name : typeof error);
    return { message: "Файлът с учениците не се отвори. Опитайте отново след малко.", failed: true };
  }
}
