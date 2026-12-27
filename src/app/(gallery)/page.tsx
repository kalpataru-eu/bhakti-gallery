import { notFound } from "next/navigation";
import { MediaGrid } from "@/components/MediaGrid";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export default async function RootPage({ searchParams }: Props) {
  await requireMember();
  const { page } = await searchParams;
  const token = typeof page === "string" ? page : undefined;
  const listing = await getLibrary().listFolder(ROOT_ID, token);
  if (!listing) notFound();
  return <MediaGrid {...listing} path="/" page={token} />;
}
