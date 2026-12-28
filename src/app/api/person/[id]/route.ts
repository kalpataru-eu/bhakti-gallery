import { isAdmin, memberPhoto } from "@/lib/auth";
import { checkMember } from "@/lib/member";
import { pictureType } from "@/lib/students";

const refuse = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "private, no-store" } });

/** A person's photo, for admins only; to a user there is no such address. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);
  const { id } = await params;
  if (!(await isAdmin(member.email)) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return refuse(404);
  try {
    const photo = await memberPhoto(id);
    const type = photo && pictureType(photo);
    if (!type) return refuse(404);
    return new Response(new Uint8Array(photo), {
      headers: { "cache-control": "private, no-cache", "content-type": type, "x-content-type-options": "nosniff" },
    });
  } catch (error) {
    console.error("person: could not read the photo", error instanceof Error ? error.name : typeof error);
    return refuse(502);
  }
}
