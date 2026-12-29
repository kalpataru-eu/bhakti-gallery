"use client";

import { useState, useSyncExternalStore } from "react";
import { CHANGED, decline, install, installWay, isDeclined } from "@/lib/install";

function subscribe(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
}

/** Offers a phone to install the site as an app. In the gallery it can be closed for good. */
export function InstallApp({ closable = false }: { closable?: boolean }) {
  const way = useSyncExternalStore(
    subscribe,
    () => (closable && isDeclined() ? null : installWay()),
    () => null,
  );
  const [closed, setClosed] = useState(false);
  if (!way || closed) return null;
  return (
    <aside className="install" aria-label="Инсталиране на приложението">
      {way === "button" ? (
        <button type="button" className="install-button" onClick={() => void install().catch(() => {})}>
          Инсталирай приложението
        </button>
      ) : (
        <p>
          <strong>Инсталирайте приложението:</strong> натиснете „Сподели“{" "}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
          </svg>{" "}
          в браузъра и изберете „Добави към началния екран“.
        </p>
      )}
      {closable && (
        <button
          type="button"
          className="install-close"
          aria-label="Затвори предложението"
          onClick={() => {
            decline();
            setClosed(true);
          }}
        >
          ✕
        </button>
      )}
    </aside>
  );
}
