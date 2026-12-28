import { query } from "@/lib/db";
import { yearOf } from "@/lib/drive/catalog";
import { getLibrary, photoDetails } from "@/lib/drive/client";
import { checkMember } from "@/lib/member";
import { photoDate, type PhotoInfo } from "@/lib/photo-info";
import { createPlaces } from "@/lib/places";

const headers = { "cache-control": "private, no-store" };
const refuse = (status: number) => new Response(null, { status, headers });

/** The name only: messages can carry the request and its token. */
const warn = (what: string, reason: unknown) =>
  console.error(`photo: ${what} failed`, reason instanceof Error ? reason.name : typeof reason);

/** When, where and with what a photo was taken, for members only. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);

  try {
    const found = await getLibrary().locate((await params).id);
    if (found?.item?.kind !== "photo") return refuse(404);
    const { item, folders } = found;
    const [details, place] = await Promise.all([
      photoDetails(item.id, item.mimeType),
      // Without the database the rest is still worth showing.
      createPlaces(query).find(folders.map(({ id }) => id)).catch((error) => warn("place", error)),
    ]);
    const date = photoDate(details.time);
    const names = [item.name, ...folders.map(({ name }) => name).reverse()];
    const year = date ? undefined : names.map((name) => yearOf(name)).find(Boolean);
    const { width, height, location } = details;
    const info: PhotoInfo = {
      date: date ?? (year ? String(year) : undefined),
      fromFolder: !!year,
      place: place?.place,
      map: location && `https://www.google.com/maps?q=${location.latitude},${location.longitude}`,
      album: folders.at(-1)!,
      camera: details.camera,
      size: width && height ? `${width} × ${height}` : undefined,
    };
    return Response.json(info, { headers });
  } catch (error) {
    warn("Drive", error);
    return refuse(502);
  }
}
