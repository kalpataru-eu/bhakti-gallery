"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { getLibrary } from "@/lib/drive/client";
import { requireAdmin } from "@/lib/member";
import { createPlaces, MAX_PLACE } from "@/lib/places";

export type Reply = { message: string; failed?: boolean };

// Anyone can post to an action, so it checks the sender itself.
export async function savePlace(_: Reply, form: FormData): Promise<Reply> {
  const admin = await requireAdmin();
  const folder = String(form.get("folder") ?? "");
  const place = String(form.get("place") ?? "").replace(/\s+/g, " ").trim();
  if (place.length > MAX_PLACE) return { message: `Най-много ${MAX_PLACE} знака.`, failed: true };
  try {
    const found = await getLibrary().locate(folder);
    if (found?.item?.kind !== "folder") return { message: "Няма такава папка.", failed: true };
    await createPlaces(query).set(admin.email, found.item.id, place);
  } catch (error) {
    console.error("places: could not save", error instanceof Error ? error.name : typeof error);
    return { message: "Мястото не е записано. Опитайте отново след малко.", failed: true };
  }
  revalidatePath(`/f/${folder}`);
  return { message: place ? "Записано." : "Мястото е махнато." };
}
