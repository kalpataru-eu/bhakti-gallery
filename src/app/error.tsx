"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="card">
      <h1>Нещо се обърка</h1>
      <p>Опитайте отново след малко.</p>
      <button type="button" onClick={() => retry()}>
        Опитай пак
      </button>
    </main>
  );
}
