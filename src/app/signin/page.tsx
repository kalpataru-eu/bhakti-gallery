import { SignInForm } from "./form";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="card">
      <h1>Бхакти архив</h1>
      {error && (
        <p role="alert">
          {error === "link"
            ? "Връзката вече е използвана или е изтекла. Поискайте нова."
            : "Входът не успя. Опитайте отново."}
        </p>
      )}
      <SignInForm />
      <p>
        <a href="/privacy">Поверителност</a>
      </p>
    </main>
  );
}
