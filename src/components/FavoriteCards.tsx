import type { Collection } from "@/lib/collections";
import type { Catalog, CatalogFolder } from "@/lib/drive/catalog";
import { FolderCard } from "./Cards";
import { CollectionCard } from "./CollectionCard";
import { Heart } from "./Heart";

type Props = { folders: CatalogFolder[]; collections: Collection[]; catalog: Catalog | null };

/** What the member marked with a heart: folders of the archive, then their own albums and playlists. */
export function FavoriteCards({ folders, collections, catalog }: Props) {
  return (
    <ul className="cards">
      {folders.map((folder) => (
        <li key={folder.id}>
          <FolderCard href={`/f/${folder.id}`} name={folder.name} known={folder} />
          <Heart what="folder" id={folder.id} name={folder.name} on />
        </li>
      ))}
      {collections.map((one) => (
        <li key={one.id}>
          <CollectionCard collection={one} catalog={catalog} />
        </li>
      ))}
    </ul>
  );
}
