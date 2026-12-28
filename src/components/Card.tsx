import type { ReactNode } from "react";
import { Brand } from "./Brand";

/** A page outside the gallery: the logo above one small panel. Nothing of the archive shows here. */
export function Card({ children }: { children: ReactNode }) {
  return (
    <main className="card-page">
      <Brand />
      <div className="card">{children}</div>
    </main>
  );
}
