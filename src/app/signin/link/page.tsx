import { redirect } from "next/navigation";
import { Card } from "@/components/Card";

export const metadata = { referrer: "no-referrer" as const };

/**
 * Where the emailed link lands. Only the button spends the token, so a mail
 * scanner that opens the link does not use it up.
 */
export default async function LinkPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { token } = await searchParams;
  if (typeof token !== "string") redirect("/signin?error=link");
  return (
    <Card>
      <h1>Вход</h1>
      <form method="get" action="/api/auth/magic-link/verify">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="callbackURL" value="/" />
        <button type="submit">Влез</button>
      </form>
    </Card>
  );
}
