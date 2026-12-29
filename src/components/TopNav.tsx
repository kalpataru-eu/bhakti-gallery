"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { parseType, withType, type MediaKind } from "@/lib/drive/types";
import { Icon } from "./Icon";

const WAIT_MS = 350;
const VIEWS = [
  ["photo", "Снимки"],
  ["video", "Видео"],
  ["audio", "Аудио"],
] as const;

/** The search, and the one choice of type: it stays while the member goes from folder to folder. */
export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const listing = pathname === "/all";
  const inFolder = pathname.startsWith("/f/");
  const type = parseType(params.get("type"));
  const words = listing ? (params.get("q") ?? "") : "";
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Until the new list is here, so that a tap is seen to have worked.
  const [busy, startTransition] = useTransition();

  // Follow the address, but never overwrite what is being typed.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = words;
  }, [words]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go() {
    clearTimeout(timer.current);
    const next = new URLSearchParams(listing ? params.toString() : type ? { type } : undefined);
    next.delete("page");
    const text = input.current?.value.trim() ?? "";
    if (text) next.set("q", text);
    else next.delete("q");
    const to = `/all?${next}`;
    startTransition(() => {
      if (listing) router.replace(to, { scroll: false });
      else if (text) router.push(to);
    });
  }

  /** The same folder or search with another type; pressing the chosen one in a search lets it go. */
  function typeHref(kind: MediaKind) {
    if (inFolder) return withType(pathname, kind);
    if (!words) return withType("/all", kind);
    return withType(`/all?q=${encodeURIComponent(words)}`, kind === type ? undefined : kind);
  }
  const audio = /^\/(books|a)(\/|$)/.test(pathname);

  return (
    <>
      <form
        className="find"
        role="search"
        aria-busy={busy}
        action="/all"
        onSubmit={(event) => {
          event.preventDefault();
          go();
        }}
      >
        <Icon name="search" />
        <input
          ref={input}
          type="search"
          name="q"
          defaultValue={words}
          autoComplete="off"
          aria-label="Търсене в архива"
          placeholder="Търси запис, видео, снимка"
          onChange={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(go, WAIT_MS);
          }}
        />
        {/* The browser's own is too small for a finger; styles hide it, and this one while there is no text. */}
        <button
          type="button"
          className="clear"
          aria-label="Изчисти търсенето"
          onClick={() => {
            if (!input.current) return;
            input.current.value = "";
            input.current.focus();
            go();
          }}
        >
          <Icon name="close" />
        </button>
      </form>
      <nav className="views" aria-label="Изглед">
        <Link
          href={inFolder && type ? pathname : "/"}
          aria-current={!type && (pathname === "/" || inFolder) ? "page" : undefined}
        >
          <Icon name="folder" />
          Папки
        </Link>
        {VIEWS.map(([kind, label]) => (
          <Link
            key={kind}
            href={typeHref(kind)}
            aria-current={type === kind || (!type && kind === "audio" && audio) ? "page" : undefined}
          >
            <Icon name={kind} />
            {label}
          </Link>
        ))}
        <Link href="/mine" aria-current={/^\/mine(\/|$)/.test(pathname) ? "page" : undefined}>
          <Icon name="mine" />
          Моите
        </Link>
      </nav>
    </>
  );
}
