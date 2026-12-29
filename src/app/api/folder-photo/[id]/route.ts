import { query } from "@/lib/db";
import { isDriveId } from "@/lib/drive/types";
import { createFolderLooks } from "@/lib/folder-looks";
import { checkMember } from "@/lib/member";

const refuse = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "private, no-store" } });

/** The photo an admin gave a main folder, for members only. A new photo has a new address (`?v=`). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);
  const { id } = await params;
  if (!isDriveId(id)) return refuse(404);
  try {
    const photo = await createFolderLooks(query).photo(id);
    if (!photo) return refuse(404);
    return new Response(new Uint8Array(photo), {
      headers: { "cache-control": "private, max-age=604800", "content-type": "image/jpeg", "x-content-type-options": "nosniff", vary: "cookie" },
    });
  } catch (error) {
    console.error("folder looks: could not read the photo", error instanceof Error ? error.name : typeof error);
    return refuse(502);
  }
}
