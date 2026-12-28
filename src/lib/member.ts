import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, isAllowed } from "@/lib/auth";

/** The member behind a request, or the status to refuse it with. */
export async function checkMember(
  requestHeaders: Headers,
): Promise<{ email: string } | 401 | 403> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return 401;
  const { email, emailVerified } = session.user;
  if (!emailVerified || !(await isAllowed(email))) return 403;
  return { email };
}

/** Every gallery page calls this: the list is checked on each request. */
export async function requireMember(): Promise<{ email: string }> {
  const member = await checkMember(await headers());
  if (member === 401) redirect("/signin");
  if (member === 403) redirect("/denied");
  return member;
}

export type Profile = { name: string; email: string; image?: string };

/** Who the header greets; null without a session. It is no access check. */
export async function currentProfile(): Promise<Profile | null> {
  // Read first: it marks the page as made per request, before auth asks for its keys.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { name, email, image } = session.user;
  // The page asks Google for the picture, and no one else.
  const google = !!image && /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//.test(image);
  return { name: name?.trim() || email, email, image: google ? image : undefined };
}
