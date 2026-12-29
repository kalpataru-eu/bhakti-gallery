import { FolderShell } from "@/components/FolderShell";
import { LatestCards } from "@/components/LatestCards";
import { getCatalog } from "@/lib/catalog";
import { query } from "@/lib/db";
import { folderLooks } from "@/lib/folder-looks";
import { latest } from "@/lib/drive/catalog";
import { ROOT_ID } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const SHOWN = 60;

/** The last things put in the archive. */
export default async function NewPage() {
  await requireMember();
  const [catalog, looks] = await Promise.all([getCatalog(), folderLooks(query)]);
  const entries = catalog ? latest(catalog, SHOWN) : [];
  return (
    <FolderShell catalog={catalog} current={ROOT_ID} looks={looks}>
      <h1>Най-нови</h1>
      {catalog && entries.length ? (
        <LatestCards catalog={catalog} entries={entries} />
      ) : (
        <p>Списъкът на архива още се подготвя. Опитайте пак след минута.</p>
      )}
    </FolderShell>
  );
}
