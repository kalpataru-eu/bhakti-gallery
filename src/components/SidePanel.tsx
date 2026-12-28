"use client";

import { useState, type ReactNode } from "react";

/** A side list that a phone folds away behind a button. */
export function SidePanel({ label, now, children }: { label: string; now: string; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <nav className="side" aria-label={label}>
      <button type="button" className="side-toggle" aria-expanded={shown} onClick={() => setShown(!shown)}>
        {label}: {now}
      </button>
      <div className="side-body" data-shown={shown || undefined}>
        {children}
      </div>
    </nav>
  );
}
