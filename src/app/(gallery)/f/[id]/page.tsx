import { notFound } from "next/navigation";
import { FolderShell } from "@/components/FolderShell";
import { MediaGrid } from "@/components/MediaGrid";
import { isAdmin } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { query } from "@/lib/db";
import { folderLooks } from "@/lib/folder-looks";
import { favoriteFolders } from "@/lib/favorites";
import { getLibrary } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";
import { createPlaces } from "@/lib/places";
import { typeFilter } from "@/lib/type-filter";
import { PlaceForm } from "./place";

// The folder index is rebuilt after the response, within this limit.
export const maxDuration = 300;

// No loading.tsx or Suspense above this page: once a response streams, its
// status is 200 and notFound() can no longer answer 404.
type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[]; type?: string | string[] }>;
};

/** For admins, on a folder with photos in it; without the database it is left out. */
async function placeForm(email: string, folder: string, above: string[]) {
  if (!(await isAdmin(email))) return null;
  try {
    const found = await createPlaces(query).find([...above, folder]);
    const own = found?.folder === folder;
    return <PlaceForm key={folder} folder={folder} own={own ? found.place : undefined} above={own ? undefined : found?.place} />;
  } catch (error) {
    console.error("places: could not read", (error as Error).name);
    return null;
  }
}

export default async function FolderPage({ params, searchParams }: Props) {
  const { email } = await requireMember();
  const [{ id }, { page, type }] = await Promise.all([params, searchParams]);
  const token = typeof page === "string" ? page : undefined;
  const filter = await typeFilter(type);
  const listing = await getLibrary().listFolder(id, token, filter);
  if (!listing) notFound();
  const path = `/f/${listing.folder.id}`;
  const [catalog, favorites, looks] = await Promise.all([
    getCatalog(),
    favoriteFolders(query, email),
    folderLooks(query),
  ]);
  const { id: folder } = listing.folder;
  const hasPhotos = catalog?.folders.some((one) => one.id === folder && one.count.photo > 0);
  const note = hasPhotos && (await placeForm(email, folder, listing.crumbs.map((crumb) => crumb.id)));
  return (
    <FolderShell catalog={catalog} current={listing.folder.id} type={filter?.kind} looks={looks}>
      <MediaGrid {...listing} path={path} page={token} filter={filter} catalog={catalog} favorites={favorites} note={note} />
    </FolderShell>
  );
}
