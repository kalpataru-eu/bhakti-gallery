import Link from "next/link";
import { CollectionCard } from "@/components/CollectionCard";
import { FavoriteCards } from "@/components/FavoriteCards";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/catalog";
import { createCollections, mineHref, parseKind } from "@/lib/collections";
import { favoriteFiles, favoriteFolders, knownFiles, knownFolders } from "@/lib/favorites";
import { query } from "@/lib/db";
import { requireMember } from "@/lib/member";
import { CreateCard } from "./create";
import { RemoveButton } from "./remove";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const TABS = [
  ["album", "Албуми", "Събирайте на едно място снимки и видеа от архива.", ["албум", "албума"]],
  ["playlist", "Плейлисти", "Подредете записи, които да се пускат един след друг.", ["плейлист", "плейлиста"]],
  [
    "favorite",
    "Любими",
    "Натиснете сърчицето на снимка, видео, запис, папка, албум или плейлист. Любимите стоят тук и на началната страница.",
    ["любимо", "любими"],
  ],
] as const;
const SIGNS = { album: "photo", playlist: "audio", favorite: "heart" } as const;

/** A member's own albums and playlists; nobody else sees them. */
export default async function MinePage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { email } = await requireMember();
  const { tab: asked } = await searchParams;
  const tab = asked === "favorite" ? asked : (parseKind(asked) ?? "album");
  const [catalog, all, hearts, fileHearts] = await Promise.all([
    getCatalog(),
    createCollections(query).all(email),
    favoriteFolders(query, email),
    favoriteFiles(query, email),
  ]);
  const folders = knownFolders(hearts, catalog);
  const files = knownFiles(fileHearts, catalog);
  const loved = all.filter((one) => one.favorite);
  const own = all.filter((one) => one.kind === tab);
  const counts = {
    album: all.filter((one) => one.kind === "album").length,
    playlist: all.filter((one) => one.kind === "playlist").length,
    favorite: folders.length + loved.length + files.length,
  };
  const hint = TABS.find(([one]) => one === tab)![2];

  return (
    <div className="mine">
      <h1>Моите</h1>
      <p>Виждате ги само вие.</p>
      <ul className="mine-tabs" aria-label="Моите">
        {TABS.map(([one, title, , words]) => {
          const count = counts[one];
          return (
            <li key={one}>
              <Link href={mineHref(one)} aria-current={one === tab ? "page" : undefined}>
                <span className="sign">
                  <Icon name={SIGNS[one]} />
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
        {!counts[tab] && <p>{hint}</p>}
        {tab === "favorite" ? (
          <FavoriteCards folders={folders} collections={loved} files={files} catalog={catalog} />
        ) : (
          <ul className="cards">
            {own.map((one) => (
              <li key={one.id}>
                <CollectionCard collection={one} catalog={catalog} />
                <RemoveButton id={one.id} kind={one.kind} name={one.name} />
              </li>
            ))}
            {/* Keyed, so that a half-typed name does not move to the other tab. */}
            <li key={`new-${tab}`}>
              <CreateCard kind={tab} />
            </li>
          </ul>
        )}
      </section>
    </div>
  );
}
