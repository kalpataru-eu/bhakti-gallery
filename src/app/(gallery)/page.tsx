import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FolderShell } from "@/components/FolderShell";
import { LatestCards } from "@/components/LatestCards";
import { MediaGrid } from "@/components/MediaGrid";
import { getCatalog } from "@/lib/catalog";
import { latest } from "@/lib/drive/catalog";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { parseType, withType } from "@/lib/drive/types";
import { requireMember } from "@/lib/member";

// The folder index is rebuilt after the response, within this limit.
export const maxDuration = 300;

// Two rows on a wide screen; a phone shows the first four.
const NEWS = 8;

type Props = {
  searchParams: Promise<{ page?: string | string[]; type?: string | string[] }>;
};

export default async function RootPage({ searchParams }: Props) {
  await requireMember();
  const { page, type } = await searchParams;
  const token = typeof page === "string" ? page : undefined;
  // A type has its own start, across the folders.
  const kind = parseType(type);
  if (kind) redirect(withType("/all", kind));
  const listing = await getLibrary().listFolder(ROOT_ID, token);
  if (!listing) notFound();
  const catalog = await getCatalog();
  const news = catalog && !token ? latest(catalog, NEWS) : [];
  const lead = catalog && news.length > 0 && (
    <section className="news">
      <h2>Най-нови</h2>
      <LatestCards catalog={catalog} entries={news} />
      <Link className="more" href="/new">
        Още нови
      </Link>
    </section>
  );
  return (
    <FolderShell catalog={catalog} current={ROOT_ID}>
      <MediaGrid {...listing} path="/" page={token} catalog={catalog} lead={lead} />
    </FolderShell>
  );
}
