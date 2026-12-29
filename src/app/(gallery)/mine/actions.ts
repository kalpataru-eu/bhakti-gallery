"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { createCollections, MAX_FILES, MAX_NAME, mineHref, parseKind, present } from "@/lib/collections";
import { query } from "@/lib/db";
import { createFavorites } from "@/lib/favorites";
import { requireMember } from "@/lib/member";

export type Reply = { message: string; failed?: boolean };
export type Choice = { id: string; name: string; count: number };

const collections = createCollections(query);

function failure(error: unknown): Reply {
  console.error("collections: could not save", error instanceof Error ? error.name : typeof error);
  return { message: "Не е записано. Опитайте отново след малко.", failed: true };
}
const GONE: Reply = { message: "Този списък вече го няма.", failed: true };
const tidy = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim();
const badName = (name: string): Reply | null =>
  !name
    ? { message: "Напишете име.", failed: true }
    : name.length > MAX_NAME
      ? { message: `Най-много ${MAX_NAME} знака.`, failed: true }
      : null;

// Anyone can post to an action, so each one checks the sender itself, and the
// queries look only at what belongs to them.

/** What a file can be added to; null when the database does not answer. */
export async function choices(kind: string): Promise<Choice[] | null> {
  const { email } = await requireMember();
  try {
    return (await collections.all(email))
      .filter((one) => one.kind === kind)
      .map(({ id, name, files }) => ({ id, name, count: files.length }));
  } catch (error) {
    failure(error);
    return null;
  }
}

/** Adds files to the collection `to.id`, or to a new one called `to.name`. */
export async function addFiles(kind: string, files: string[], to: { id?: string; name?: string }): Promise<Reply> {
  const { email } = await requireMember();
  const known = parseKind(kind);
  if (!known || !Array.isArray(files) || !files.length) return { message: "", failed: true };
  if (files.length > MAX_FILES) return { message: `Най-много ${MAX_FILES} наведнъж.`, failed: true };
  const name = tidy(to?.name);
  const bad = to?.id ? null : badName(name);
  if (bad) return bad;
  try {
    const catalog = await getCatalog();
    if (!catalog) return { message: "Списъкът на архива още се подготвя. Опитайте след минута.", failed: true };
    const ids = present(known, files.map(String), catalog).map((file) => file.id);
    if (!ids.length) return { message: "Този файл още не е в списъка на архива. Опитайте по-късно.", failed: true };
    const id = to.id ? String(to.id) : await collections.create(email, known, name);
    const added = await collections.add(email, id, known, ids);
    if (added === null) return GONE;
    // No revalidatePath: it would render the open page anew and stop a recording that plays.
    if (!added) return { message: "Вече е добавено там." };
    return { message: added === 1 ? "Добавено." : `Добавени: ${added}.` };
  } catch (error) {
    return failure(error);
  }
}

/** A heart put on a folder or a file of the archive or on their own album or playlist, or taken off; false if it was not written. */
export async function favorite(what: string, id: string, on: boolean): Promise<boolean> {
  const { email } = await requireMember();
  try {
    if (what === "collection") return await collections.favorite(email, String(id), on === true);
    if (what !== "folder" && what !== "file") return false;
    // One that left the archive can still be taken off.
    const catalog = on === true ? await getCatalog() : null;
    const known: { id: string }[] | undefined = what === "folder" ? catalog?.folders : catalog?.files;
    if (on === true && !known?.some((one) => one.id === id)) return false;
    await createFavorites(query).set(what, email, String(id), on === true);
    return true;
  } catch (error) {
    failure(error);
    return false;
  }
}

export async function create(_: Reply, form: FormData): Promise<Reply> {
  const { email } = await requireMember();
  const kind = parseKind(form.get("kind"));
  const name = tidy(form.get("name"));
  if (!kind) return { message: "", failed: true };
  const bad = badName(name);
  if (bad) return bad;
  let id;
  try {
    id = await collections.create(email, kind, name);
  } catch (error) {
    return failure(error);
  }
  redirect(`/mine/${id}`);
}

/** The button that was pressed says what: a new name, two that change places, one to take out, or the end of it all. */
export async function change(_: Reply, form: FormData): Promise<Reply> {
  const { email } = await requireMember();
  const field = (name: string) => String(form.get(name) ?? "");
  const id = field("id");
  const remove = form.has("remove");
  try {
    let ok;
    if (remove) ok = await collections.remove(email, id);
    else if (form.has("drop")) ok = await collections.drop(email, id, field("drop"));
    else if (form.has("swap")) {
      const [one = "", other = ""] = field("swap").split(" ");
      ok = await collections.swap(email, id, one, other);
    } else {
      const name = tidy(form.get("name"));
      const bad = badName(name);
      if (bad) return bad;
      ok = await collections.rename(email, id, name);
    }
    if (!ok) return GONE;
  } catch (error) {
    return failure(error);
  }
  if (remove) redirect(mineHref(parseKind(form.get("kind"))));
  revalidatePath(`/mine/${id}`);
  return { message: form.has("rename") ? "Записано." : "" };
}
