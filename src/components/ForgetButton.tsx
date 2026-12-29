"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendProgress } from "@/lib/progress";
import { Icon } from "./Icon";

/** Takes a file out of the strip of begun ones. */
export function ForgetButton({ file, title }: { file: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="bin"
      aria-label={`Махни от „Продължи“: ${title}`}
      title="Махни"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        if (await sendProgress(file, 0)) router.refresh();
        setBusy(false);
      }}
    >
      <Icon name="close" />
    </button>
  );
}
