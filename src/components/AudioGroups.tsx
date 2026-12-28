import Link from "next/link";
import type { Genre } from "@/lib/drive/genre";

export type AudioGroup = Exclude<Genre, "festival">;

const GROUPS: [AudioGroup, string][] = [
  ["kirtan", "Бхаджани"],
  ["lecture", "Лекции"],
  ["book", "Книги"],
  ["other", "Други"],
];

type Props = {
  now?: Genre;
  counts: Record<AudioGroup, number>;
  href: (group?: AudioGroup) => string;
};

/** What the audio is divided into. */
export function AudioGroups({ now, counts, href }: Props) {
  return (
    <ul className="filter" aria-label="Група">
      <li>
        <Link href={href()} aria-current={now ? undefined : "page"}>
          Всички
        </Link>
      </li>
      {GROUPS.filter(([group]) => counts[group] || group === now).map(([group, label]) => (
        <li key={group}>
          <Link href={href(group)} aria-current={group === now ? "page" : undefined}>
            {label} <span className="number">{counts[group]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
