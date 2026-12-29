import Link from "next/link";
import { Thumb } from "@/components/Cards";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/catalog";
import { createCollections, mineHref, parseKind, present, type Collection } from "@/lib/collections";
import { query } from "@/lib/db";
import { requireMember } from "@/lib/member";
import { CreateCard } from "./create";
import { RemoveButton } from "./remove";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const TABS = [
  ["album", "Албуми", "Събирайте на едно място снимки и видеа от архива.", ["албум", "албума"]],
  ["playlist", "Плейлисти", "Подредете записи, които да се пускат един след друг.", ["плейлист", "плейлиста"]],
] as const;

/** A member's own albums and playlists; nobody else sees them. */
export default async function MinePage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { email } = await requireMember();
  const kind = parseKind((await searchParams).tab) ?? "album";
  const [catalog, all] = await Promise.all([getCatalog(), createCollections(query).all(email)]);

  const own = all.filter((one) => one.kind === kind);
  const hint = TABS.find(([one]) => one === kind)![2];

  const card = ({ id, kind, name, files }: Collection) => {
    const here = catalog ? present(kind, files, catalog) : [];
    const count = catalog ? here.length : files.length;
    const playlist = kind === "playlist";
    return (
      <li key={id}>
        <Link className="card-link folder" href={`/mine/${id}`}>
          <span className="cover">
            <Icon name={playlist ? "audio" : "photo"} />
            {!playlist && here[0] && <Thumb id={here[0].id} />}
          </span>
          <span className="name">{name}</span>
          <span className="counts">
            {count ? `${count} ${playlist ? (count === 1 ? "запис" : "записа") : count === 1 ? "файл" : "файла"}` : "празен"}
          </span>
        </Link>
        <RemoveButton id={id} kind={kind} name={name} />
      </li>
    );
  };

  return (
    <div className="mine">
      <h1>Моите</h1>
      <p>Виждате ги само вие.</p>
      <ul className="mine-tabs" aria-label="Моите">
        {TABS.map(([one, title, , words]) => {
          const count = all.filter((each) => each.kind === one).length;
          return (
            <li key={one}>
              <Link href={mineHref(one)} aria-current={one === kind ? "page" : undefined}>
                <span className="sign">
                  <Icon name={one === "playlist" ? "audio" : "photo"} />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{count ? `${count} ${words[count === 1 ? 0 : 1]}` : "още няма"}</small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <section>
        {!own.length && <p>{hint}</p>}
        <ul className="cards">
          {own.map(card)}
          {/* Keyed, so that a half-typed name does not move to the other tab. */}
          <li key={`new-${kind}`}>
            <CreateCard kind={kind} />
          </li>
        </ul>
      </section>
    </div>
  );
}
