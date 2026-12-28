"use client";

import { Card } from "@/components/Card";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <Card>
      <h1>Нещо се обърка</h1>
      <p>Опитайте отново след малко.</p>
      <button type="button" onClick={() => retry()}>
        Опитай пак
      </button>
    </Card>
  );
}
