import { requireMember } from "@/lib/member";

export default async function Home() {
  await requireMember();
  return (
    <main>
      <h1>Бхакти архив</h1>
    </main>
  );
}
