/* Pictures of the printed books, named so in the drive's Admin/Covers folder and
   not in this public repository. Without one the cover shows its title. */
const COVERS: [RegExp, string][] = [
  [/съкровище/i, "treasure"],
  [/гитамала/i, "gitamala"],
  [/гита.*как[ъв].* е$/i, "gita"],
];

function coverOf(title: string, part?: string): string | undefined {
  if (/бхагаватам/i.test(title)) return `sb-${/^Песен (\d+)$/.exec(part ?? "")?.[1] ?? 1}`;
  return COVERS.find(([name]) => name.test(title))?.[1];
}

/** The caller writes the title below: the picture may be of another language's edition. */
export function BookCover({ title, part }: { title: string; part?: string }) {
  const cover = coverOf(title, part);
  return (
    <span className="book" aria-hidden="true">
      <span className="book-title">{part ?? title}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- small, and already the right size */}
      {cover && <img src={`/api/cover/${cover}`} alt="" loading="lazy" />}
    </span>
  );
}
