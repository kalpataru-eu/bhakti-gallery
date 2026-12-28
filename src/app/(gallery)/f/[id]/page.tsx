import { notFound } from "next/navigation";
import { FolderShell } from "@/components/FolderShell";
import { MediaGrid } from "@/components/MediaGrid";
import { getCatalog } from "@/lib/catalog";
import { getLibrary } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";
import { typeFilter } from "@/lib/type-filter";

// The folder index is rebuilt after the response, within this limit.
export const maxDuration = 300;

// No loading.tsx or Suspense above this page: once a response streams, its
// status is 200 and notFound() can no longer answer 404.
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[]; type?: string | string[] }>;
};

export default async function FolderPage({ params, searchParams }: Props) {
  await requireMember();
  const [{ id }, { page, type }] = await Promise.all([params, searchParams]);
  const token = typeof page === "string" ? page : undefined;
  const filter = await typeFilter(type);
  const listing = await getLibrary().listFolder(id, token, filter);
  if (!listing) notFound();
  const path = `/f/${listing.folder.id}`;
  const catalog = await getCatalog();
  return (
    <FolderShell catalog={catalog} current={listing.folder.id} type={filter?.kind}>
      <MediaGrid {...listing} path={path} page={token} filter={filter} catalog={catalog} />
    </FolderShell>
  );
}
