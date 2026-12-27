import { fetchMedia, getLibrary } from "@/lib/drive/client";
import { checkMember } from "@/lib/member";
import { parseRange } from "@/lib/range";

/** A request without a range gets the whole file, which may take a while. */
export const maxDuration = 300;

const NO_STORE = { "cache-control": "private, no-store" };

const refuse = (status: number, headers?: Record<string, string>) =>
  new Response(null, { status, headers: { ...NO_STORE, ...headers } });

/** The name only: Google's messages can carry the request and its token. */
function driveFailed(reason: unknown) {
  console.error("audio: Drive failed", reason instanceof Error ? reason.name : reason);
  return refuse(502);
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return refuse(member);

  const { id } = await params;
  let item;
  try {
    item = await getLibrary().getItem(id);
  } catch (error) {
    return driveFailed(error);
  }
  if (item?.kind !== "audio" || item.openInDrive) return refuse(404);

  const size = item.size ?? 0;
  const range = parseRange(request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    return refuse(416, { "content-range": `bytes */${size}` });
  }

  let upstream: Response;
  try {
    upstream = await fetchMedia(
      item.id,
      range && `bytes=${range.start}-${range.end}`,
      request.signal,
    );
  } catch (error) {
    // The listener skipped or sought away: not a Drive failure.
    if (request.signal.aborted) return refuse(499);
    return driveFailed(error);
  }
  if (upstream.status !== (range ? 206 : 200)) {
    void upstream.body?.cancel().catch(() => {});
    // The file shrank since its size was cached.
    if (upstream.status === 416) return refuse(416);
    return driveFailed(upstream.status);
  }

  const headers = new Headers({
    ...NO_STORE,
    "accept-ranges": "bytes",
    "content-type": item.mimeType === "application/ogg" ? "audio/ogg" : item.mimeType,
    "x-content-type-options": "nosniff",
  });
  // What Drive says it is sending, not what we expect.
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
