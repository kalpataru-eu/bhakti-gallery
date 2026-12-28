"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

const WAIT_MS = 350;
const VIEWS = [
  ["photo", "Снимки"],
  ["video", "Видео"],
  ["audio", "Аудио"],
] as const;

/** The two ways through the archive, by folder and by type, and the search. */
export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const listing = pathname === "/all";
  const type = listing ? params.get("type") : null;
  const words = listing ? (params.get("q") ?? "") : "";
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Follow the address, but never overwrite what is being typed.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = words;
  }, [words]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go() {
    clearTimeout(timer.current);
    const next = new URLSearchParams(listing ? params.toString() : "");
    next.delete("page");
    const text = input.current?.value.trim() ?? "";
    if (text) next.set("q", text);
    else next.delete("q");
    const to = `/all?${next}`;
    if (listing) router.replace(to, { scroll: false });
    else if (text) router.push(to);
  }

  return (
    <>
      <form
        className="find"
        role="search"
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
      </form>
      <nav className="views" aria-label="Изглед">
        <Link href="/" aria-current={pathname === "/" || pathname.startsWith("/f/") ? "page" : undefined}>
          <Icon name="folder" />
          Папки
        </Link>
        {VIEWS.map(([kind, label]) => (
          <Link key={kind} href={`/all?type=${kind}`} aria-current={type === kind || (kind === "audio" && /^\/(books|a)(\/|$)/.test(pathname)) ? "page" : undefined}>
            <Icon name={kind} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
