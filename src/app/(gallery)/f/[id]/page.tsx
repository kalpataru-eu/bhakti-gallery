import { notFound } from "next/navigation";
import { MediaGrid } from "@/components/MediaGrid";
import { getLibrary } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";

// No loading.tsx or Suspense above this page: once a response streams, its
// status is 200 and notFound() can no longer answer 404.
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function FolderPage({ params, searchParams }: Props) {
  await requireMember();
  const [{ id }, { page }] = await Promise.all([params, searchParams]);
  const token = typeof page === "string" ? page : undefined;
  const listing = await getLibrary().listFolder(id, token);
  if (!listing) notFound();
  return <MediaGrid {...listing} path={`/f/${listing.folder.id}`} page={token} />;
}
