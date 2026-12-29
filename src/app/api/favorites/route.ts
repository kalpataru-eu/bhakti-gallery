import { query } from "@/lib/db";
import { createFavorites } from "@/lib/favorites";
import { checkMember } from "@/lib/member";

const headers = { "cache-control": "private, no-store" };

/** The ids of the files a member marked with a heart. */
export async function GET(request: Request) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return new Response(null, { status: member, headers });
  try {
    return Response.json(await createFavorites(query).files(member.email), { headers });
  } catch (error) {
    console.error("favorites: could not read", (error as Error).name);
    return new Response(null, { status: 502, headers });
  }
}
