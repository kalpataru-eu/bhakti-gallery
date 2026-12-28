"use server";

import { revalidatePath } from "next/cache";
import { addMember, removeMember, setRole } from "@/lib/auth";
import { requireAdmin } from "@/lib/member";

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

export async function change(_: Reply, form: FormData): Promise<Reply> {
  const admin = await requireAdmin();
  const email = String(form.get("email") ?? "");
  const what = form.get("what");
  if (what !== "remove" && what !== "admin" && what !== "user") return { message: "", failed: true };
  try {
    const result = await (what === "remove" ? removeMember(admin.email, email) : setRole(admin.email, email, what));
    if (result === "refused") return REFUSED;
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/members");
  return { message: "" };
}
