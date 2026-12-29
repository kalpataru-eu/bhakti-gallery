import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FolderShell } from "@/components/FolderShell";
import { ContinueCards } from "@/components/ContinueCards";
import { FavoriteStrip } from "@/components/FavoriteCards";
import { LatestCards } from "@/components/LatestCards";
import { MediaGrid } from "@/components/MediaGrid";
import { getCatalog } from "@/lib/catalog";
import { createCollections, mineHref, type Collection } from "@/lib/collections";
import { query } from "@/lib/db";
import { latest } from "@/lib/drive/catalog";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { parseType, withType } from "@/lib/drive/types";
import { folderLooks } from "@/lib/folder-looks";
import { favoriteFiles, favoriteFolders, knownFiles, knownFolders } from "@/lib/favorites";
import { begun } from "@/lib/progress";
import { requireMember } from "@/lib/member";

// The folder index is rebuilt after the response, within this limit.
export const maxDuration = 300;

// Two rows on a wide screen; a phone shows the first four.
const NEWS = 8;
const BEGUN = 12;
const LOVED = 20;

type Props = {
  searchParams: Promise<{ page?: string | string[]; type?: string | string[] }>;
};

/** Without the database the start page is shown without them. */
async function favoriteCollections(email: string): Promise<Collection[]> {
  try {
    return (await createCollections(query).all(email)).filter((one) => one.favorite);
  } catch (error) {
    console.error("favorites: could not read", (error as Error).name);
    return [];
  }
}

export default async function RootPage({ searchParams }: Props) {
  const { email } = await requireMember();
  const { page, type } = await searchParams;
  const token = typeof page === "string" ? page : undefined;
  // A type has its own start, across the folders.
  const kind = parseType(type);
  if (kind) redirect(withType("/all", kind));
  const listing = await getLibrary().listFolder(ROOT_ID, token);
  if (!listing) notFound();
  const [catalog, favorites, own, started, hearts, looks] = await Promise.all([
    getCatalog(),
    favoriteFolders(query, email),
    token ? [] : favoriteCollections(email),
    token ? [] : begun(query, email),
    token ? [] : favoriteFiles(query, email),
    folderLooks(query),
  ]);
  const folders = token ? [] : knownFolders(favorites, catalog);
  const news = catalog && !token ? latest(catalog, NEWS) : [];
  const lovedFiles = knownFiles(hearts, catalog).slice(0, LOVED);
  const loved = own.length + folders.length + lovedFiles.length > 0 && (
    <section className="loved">
      <h2>
        <Link href={mineHref("favorite")}>Любими ›</Link>
      </h2>
      <FavoriteStrip folders={folders} collections={own} files={lovedFiles} catalog={catalog} looks={looks} />
    </section>
  );
  const files = new Map(started.length ? catalog?.files.map((file) => [file.id, file]) : []);
  const unfinished = started
    .flatMap((one) => {
      const of = files.get(one.file);
      return of ? [{ ...one, of }] : [];
    })
    .slice(0, BEGUN);
  const strip = unfinished.length > 0 && (
    <section className="loved">
      <h2>Продължи</h2>
      <ContinueCards entries={unfinished} />
    </section>
  );
  const latestCards = catalog && news.length > 0 && (
    <section className="news">
      <h2>Най-нови</h2>
      <LatestCards catalog={catalog} entries={news} />
      <Link className="more" href="/new">
        Още нови
      </Link>
    </section>
  );
  const lead = (strip || latestCards || loved) && (
    <>
      {strip}
      {latestCards}
      {loved}
    </>
  );
  return (
    <FolderShell catalog={catalog} current={ROOT_ID} looks={looks}>
      <MediaGrid {...listing} path="/" page={token} catalog={catalog} favorites={favorites} looks={looks} lead={lead} />
    </FolderShell>
  );
}
