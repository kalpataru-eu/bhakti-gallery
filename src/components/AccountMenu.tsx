"use client";

import { createAuthClient } from "better-auth/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Profile } from "@/lib/member";
import { chooseTheme, currentTheme, type Theme } from "@/lib/theme";
import { Icon } from "./Icon";

const client = createAuthClient();

/** Google's picture over the first letter, which shows if there is none or it fails. */
function Face({ name, image }: { name: string; image?: string }) {
  return (
    <span className="face" aria-hidden="true">
      {name.slice(0, 1).toLocaleUpperCase("bg")}
      {/* eslint-disable-next-line @next/next/no-img-element -- no bytes through our server */}
      {image && <img src={image} alt="" referrerPolicy="no-referrer" onError={(event) => event.currentTarget.remove()} />}
    </span>
  );
}

/** Only in the open menu, so it is never rendered on the server. */
function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const light = theme === "light";
  return (
    <button
      type="button"
      role="switch"
      className="theme"
      aria-label="Светъл фон"
      aria-checked={light}
      onClick={() => {
        const next = light ? "dark" : "light";
        chooseTheme(next);
        setTheme(next);
      }}
    >
      <Icon name="moon" />
      <Icon name="sun" />
    </button>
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
          <ThemeSwitch />
          {admin && (
            <Link href="/members" className="leave" onClick={() => setOpen(false)}>
              <Icon name="people" />
              Достъп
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
