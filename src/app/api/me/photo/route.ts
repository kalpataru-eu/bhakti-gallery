import { ownPhoto } from "@/lib/auth";
import { checkMember } from "@/lib/member";
import { pictureType } from "@/lib/students";

const refuse = (status: number, cache = "private, no-store") =>
  new Response(null, { status, headers: { "cache-control": cache } });

/** The member's own photo from the list of people, and nobody else's. */
export async function GET(request: Request) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);
  try {
    const photo = await ownPhoto(member.email);
    const type = photo && pictureType(photo);
    // Most have none: not asked again on every page.
    if (!type) return refuse(404, "private, max-age=600");
    return new Response(new Uint8Array(photo), {
      headers: { "cache-control": "private, max-age=600", "content-type": type, "x-content-type-options": "nosniff", vary: "cookie" },
    });
  } catch (error) {
    console.error("me: could not read the photo", error instanceof Error ? error.name : typeof error);
    return refuse(502);
  }
}
