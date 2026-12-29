import { headers } from "next/headers";
import { Card } from "@/components/Card";
import { InstallApp } from "@/components/InstallApp";
import { SignInForm } from "./form";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error } = await searchParams;
  // Google refuses the local address a phone opens a developer's copy at.
  const onPhone =
    process.env.NODE_ENV !== "production" &&
    !!process.env.DEV_HOST &&
    (await headers()).get("host") === process.env.DEV_HOST;
  return (
    <Card>
      <h1>Вход</h1>
      {/* Above the form: on an iPhone the installed app asks to sign in again. */}
      <InstallApp />
      {error && (
        <p role="alert">
          {error === "link"
            ? "Връзката вече е използвана или е изтекла. Поискайте нова."
            : "Входът не успя. Опитайте отново."}
        </p>
      )}
      <SignInForm google={!onPhone} />
      <p className="small">
        <a href="/privacy">Поверителност</a>
      </p>
    </Card>
  );
}
