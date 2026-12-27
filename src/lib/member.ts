import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, isAllowed } from "@/lib/auth";

/** Every gallery page calls this: the list is checked on each request. */
export async function requireMember(): Promise<{ email: string }> {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/signin");
  const { email, emailVerified } = session.user;
  if (!emailVerified || !(await isAllowed(email))) redirect("/denied");
  return { email };
}
