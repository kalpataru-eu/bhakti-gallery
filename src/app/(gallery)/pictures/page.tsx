import { query } from "@/lib/db";
import { getLibrary, ROOT_ID } from "@/lib/drive/client";
import { createFolderLooks } from "@/lib/folder-looks";
import { requireAdmin } from "@/lib/member";
import { FolderLook } from "./form";

/** The pictures of the main folders. For admins only; everyone else gets "not found". */
export default async function PicturesPage() {
  await requireAdmin();
  const [listing, looks] = await Promise.all([getLibrary().listFolder(ROOT_ID), createFolderLooks(query).all()]);
  const folders = listing?.items.filter((item) => item.kind === "folder") ?? [];
  return (
    <>
      <h1>Картинки на папките</h1>
      <p className="settings-note">Избери фон за всяка основна папка, а където има снимка — и снимката. Виждат го всички.</p>
      <ul className="folder-looks">
        {folders.map(({ id, name }) => (
          <li key={id}>
            <FolderLook folder={id} name={name.trim()} saved={looks[id]} />
          </li>
        ))}
      </ul>
    </>
  );
}
