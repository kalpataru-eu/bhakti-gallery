import Link from "next/link";

export default function Denied() {
  return (
    <main className="card">
      <h1>Бхакти архив</h1>
      <p>Този имейл няма достъп. Пишете на администратора на архива.</p>
      <Link href="/signin">Вход с друг имейл</Link>
    </main>
  );
}
