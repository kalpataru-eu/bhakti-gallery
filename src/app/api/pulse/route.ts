import { getCatalog } from "@/lib/catalog";
import { query } from "@/lib/db";
import { checkMember } from "@/lib/member";
import { createStatistics } from "@/lib/statistics";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "private, no-store" } });
/** A page sends one each minute; more than this at once is not true. */
const MOST_S = 10 * 60;
const MOST_FILES = 200;

/** `{ seconds, viewed }`: how long the site was in sight since the last time, and which files were opened. */
export async function POST(request: Request) {
  const member = await checkMember(request.headers);
  if (typeof member === "number") return answer(member);
  // A form of another site cannot send this type.
  if (request.headers.get("content-type") !== "application/json") return answer(415);
  const body = (await request.json().catch(() => null)) as { seconds?: unknown; viewed?: unknown } | null;
  const seconds = body?.seconds;
  const viewed = body?.viewed ?? [];
  if (!Number.isInteger(seconds) || (seconds as number) < 0 || !Array.isArray(viewed)) return answer(400);
  const statistics = createStatistics(query);
  try {
    const asked = new Set(viewed.slice(0, MOST_FILES));
    const known = asked.size ? ((await getCatalog())?.files.filter(({ id }) => asked.has(id)) ?? []) : [];
    await Promise.all([
      statistics.visit(member.email, Math.min(seconds as number, MOST_S)),
      statistics.viewed(known.map(({ id }) => id)),
    ]);
    return answer(204);
  } catch (error) {
    console.error("statistics: could not save", (error as Error).name);
    return answer(502);
  }
}
