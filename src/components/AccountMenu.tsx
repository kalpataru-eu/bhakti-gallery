"use client";

import { createAuthClient } from "better-auth/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Profile } from "@/lib/member";
import { Icon } from "./Icon";
import { ThemeSwitch } from "./Settings";

const client = createAuthClient();

/** Google's picture; without one, the photo from the list of people; without that, the first letter. */
function Face({ name, image }: { name: string; image?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [image, "/api/me/photo"].find((one) => one && !failed.includes(one));
  return (
    <span className="face" aria-hidden="true">
      {name.slice(0, 1).toLocaleUpperCase("bg")}
      {/* eslint-disable-next-line @next/next/no-img-element -- Google's own bytes, or a small photo that needs the session */}
      {src && <img key={src} src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed([...failed, src])} />}
    </span>
  );
}

export function AccountMenu({ profile, version }: { profile: Profile; version: string }) {
  const { name, email, image, admin } = profile;
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ready" | "busy" | "failed">("ready");

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function leave() {
    setState("busy");
    const { error } = await client.signOut().catch(() => ({ error: true }));
    if (error) return setState("failed");
    // A full load, so that nothing of the archive stays in the page's memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/signin");
  }

  return (
    <div className="account" ref={box}>
      <button
        ref={button}
        type="button"
        className="account-button"
        aria-label={`Профил: ${name}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Face name={name} image={image} />
      </button>
      {open && (
        <div className="account-menu">
          <div className="who">
            <Face name={name} image={image} />
            <span>
              <strong>{name}</strong>
              {name !== email && <small>{email}</small>}
            </span>
          </div>
          <div className="theme">
            <Icon name="contrast" />
            Фон
            <ThemeSwitch />
          </div>
          <Link href="/settings" className="leave" onClick={() => setOpen(false)}>
            <Icon name="settings" />
            Настройки
          </Link>
          {admin && (
            <Link href="/members" className="leave" onClick={() => setOpen(false)}>
              <Icon name="people" />
              Достъп
            </Link>
          )}
          {admin && (
            <Link href="/pictures" className="leave" onClick={() => setOpen(false)}>
              <Icon name="palette" />
              Картинки на папките
            </Link>
          )}
          {admin && (
            <Link href="/statistics" className="leave" onClick={() => setOpen(false)}>
              <Icon name="chart" />
              Статистика
            </Link>
          )}
          <button type="button" className="leave" disabled={state === "busy"} onClick={leave}>
            <Icon name="exit" />
            Изход
          </button>
          {state === "failed" && <p role="alert">Изходът не успя. Опитайте отново.</p>}
          <p className="version">Версия {version}</p>
        </div>
      )}
    </div>
  );
}
