import { getCatalog } from "@/lib/catalog";
import { query } from "@/lib/db";
import { videoLength } from "@/lib/drive/client";
import { checkMember } from "@/lib/member";
import { createProgress, isDone, isLong } from "@/lib/progress";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "private, no-store" } });
const LONGEST_S = 24 * 60 * 60;
const whole = (value: unknown) =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= LONGEST_S ? (value as number) : undefined;

// Asked of Drive once by each instance.
const lengths = new Map<string, number>();

async function lengthOf(id: string): Promise<number | null> {
  const known = lengths.get(id);
  if (known) return known;
  try {
    const length = await videoLength(id);
    if (length) lengths.set(id, length);
    return length;
  } catch (error) {
    console.error("progress: no length", (error as Error).name);
    return null;
  }
}

/** How far a member got in a video or a recording: `{ file, seconds, length? }`; 0 seconds lets go of it. */
export async function POST(request: Request) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return answer(member);
  // A form of another site cannot send this type.
  if (request.headers.get("content-type") !== "application/json") return answer(415);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const seconds = whole(body?.seconds);
  const file = body?.file;
  if (typeof file !== "string" || seconds === undefined) return answer(400);
  const progress = createProgress(query);
  try {
    if (!seconds) {
      await progress.forget(member.email, file);
      return answer(204);
    }
    const found = (await getCatalog())?.files.find((one) => one.id === file);
    if (!found || found.kind === "photo") return answer(404);
    const length = found.kind === "video" ? await lengthOf(file) : whole(body?.length) || null;
    if (!isLong(found.kind, length)) return answer(204);
    if (isDone(seconds, length)) await progress.forget(member.email, file);
    else await progress.save(member.email, { file, seconds, length });
    return answer(204);
  } catch (error) {
    console.error("progress: could not save", (error as Error).name);
    return answer(502);
  }
}
