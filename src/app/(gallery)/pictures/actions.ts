"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { createFolderLooks, isColor, isJpeg, lookOf, MAX_PHOTO } from "@/lib/folder-looks";
import { requireAdmin } from "@/lib/member";

const isMain = async (folder: unknown) =>
  !!(await getLibrary().listFolder(ROOT_ID))?.items.some((item) => item.kind === "folder" && item.id === folder);

// Anyone can post to an action, so each checks the sender itself. False when it was not saved.

/** Null gives the folder its first colour back. */
export async function saveColor(folder: string, color: string | null): Promise<boolean> {
  const admin = await requireAdmin();
  if (color !== null && (typeof color !== "string" || !isColor(color))) return false;
  try {
    if (!(await isMain(folder))) return false;
    await createFolderLooks(query).setColor(admin.email, folder, color);
  } catch (error) {
    console.error("folder looks: could not save", error instanceof Error ? error.name : typeof error);
    return false;
  }
  revalidatePath("/", "layout");
  return true;
}

/** Without a photo in the form the folder gets its first one back. */
export async function savePhoto(form: FormData): Promise<boolean> {
  const admin = await requireAdmin();
  const folder = String(form.get("folder") ?? "");
  const sent = form.get("photo");
  if (!lookOf(folder).portrait || (sent && (!(sent instanceof Blob) || sent.size > MAX_PHOTO))) return false;
  try {
    const photo = sent instanceof Blob ? Buffer.from(await sent.arrayBuffer()) : null;
    if ((photo && !isJpeg(photo)) || !(await isMain(folder))) return false;
    await createFolderLooks(query).setPhoto(admin.email, folder, photo);
  } catch (error) {
    console.error("folder looks: could not save the photo", error instanceof Error ? error.name : typeof error);
    return false;
  }
  revalidatePath("/");
  revalidatePath("/pictures");
  return true;
}
