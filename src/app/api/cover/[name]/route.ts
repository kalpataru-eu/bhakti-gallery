import { fetchMedia, getCovers } from "@/lib/drive/client";
import { checkMember } from "@/lib/member";

const refuse = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "private, no-store" } });

/** The name only: Google's messages can carry the request and its token. */
function driveFailed(reason: unknown) {
  console.error("cover: Drive failed", reason instanceof Error ? reason.name : reason);
  return refuse(502);
}

/** A book's cover, for members only. */
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);

  try {
    const cover = await getCovers().find((await params).name);
    if (!cover) return refuse(404);
    const upstream = await fetchMedia(cover.id, null, request.signal);
    if (upstream.status !== 200) {
      void upstream.body?.cancel().catch(() => {});
      return driveFailed(upstream.status);
    }
    return new Response(upstream.body, {
      headers: {
        // Only in the member's own browser, never in a shared cache.
        "cache-control": "private, max-age=86400",
        "content-type": cover.mimeType,
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (request.signal.aborted) return refuse(499);
    return driveFailed(error);
  }
}
