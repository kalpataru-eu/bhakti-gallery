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
