import Link from "next/link";
import { notFound } from "next/navigation";
import { FolderShell } from "@/components/FolderShell";
import { LatestCards } from "@/components/LatestCards";
import { MediaGrid } from "@/components/MediaGrid";
import { getCatalog } from "@/lib/catalog";
import { latest } from "@/lib/drive/catalog";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";
import { typeFilter } from "@/lib/type-filter";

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
  const filter = await typeFilter(type);
  const listing = await getLibrary().listFolder(ROOT_ID, token, filter);
  if (!listing) notFound();
  const catalog = await getCatalog();
  const news = catalog && !filter && !token ? latest(catalog, NEWS) : [];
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
      <MediaGrid {...listing} path="/" page={token} filter={filter} catalog={catalog} lead={lead} />
    </FolderShell>
  );
}
