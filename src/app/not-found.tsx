import Link from "next/link";

export default function NotFound() {
  return (
    <main className="card">
      <h1>Няма такава страница</h1>
      <Link href="/">Към началото</Link>
    </main>
  );
}
