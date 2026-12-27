import { notFound } from "next/navigation";
import { MediaGrid } from "@/components/MediaGrid";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";
import { typeFilter } from "@/lib/type-filter";

// The folder index is rebuilt after the response, within this limit.
export const maxDuration = 300;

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
  return <MediaGrid {...listing} path="/" page={token} filter={filter} />;
}
