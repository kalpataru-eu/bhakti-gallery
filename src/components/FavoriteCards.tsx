import Link from "next/link";
import type { ReactNode } from "react";
import { mineHref, type Collection } from "@/lib/collections";
import type { Catalog, CatalogFile, CatalogFolder } from "@/lib/drive/catalog";
import { ROOT_ID } from "@/lib/drive/client";
import type { FolderLooks } from "@/lib/folder-looks";
import { AudioCard, FolderCard, Thumb, VideoCard } from "./Cards";
import { CollectionCard } from "./CollectionCard";
import { FileHeart } from "./FileHeart";
import { Heart } from "./Heart";
import { PhotoViewer } from "./PhotoViewer";

type Props = { folders: CatalogFolder[]; collections: Collection[]; files: CatalogFile[]; catalog: Catalog | null; looks?: FolderLooks };

function Lists({ folders, collections, catalog, looks }: Omit<Props, "files">) {
  return (
    <>
      {folders.map((folder) => (
        <li key={folder.id}>
          <FolderCard
            href={`/f/${folder.id}`}
            name={folder.name}
            known={folder}
            art={looks && folder.parent === ROOT_ID ? { folder: folder.id, changed: looks[folder.id] } : undefined}
          />
          <Heart what="folder" id={folder.id} name={folder.name} on />
        </li>
      ))}
      {collections.map((one) => (
        <li key={one.id}>
          <CollectionCard collection={one} catalog={catalog} />
        </li>
      ))}
    </>
  );
}

const names = (catalog: Catalog | null) => new Map(catalog?.folders.map((folder) => [folder.id, folder.name.trim()]));

/** One strip on the start page: folders and lists first, then the newest of the files. */
export function FavoriteStrip({ files, ...lists }: Props) {
  const folders = names(lists.catalog);
  return (
    <ul className="strip">
      <Lists {...lists} />
      {files.map((file) => (
        <li key={file.id}>
          {file.kind === "video" ? (
            <VideoCard id={file.id} name={file.name} />
          ) : file.kind === "audio" ? (
            <AudioCard file={file} note={folders.get(file.folder) ?? ""} />
          ) : (
            <>
              <Link className="card-link film" href={mineHref("favorite")}>
                <span className="cover">
                  <Thumb id={file.id} />
                </span>
                <span className="name">{folders.get(file.folder) ?? "Снимка"}</span>
              </Link>
              <FileHeart id={file.id} name={file.name} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Everything the member marked with a heart, by kind. */
export function FavoriteCards({ files, ...lists }: Props) {
  const folders = names(lists.catalog);
  const of = (kind: CatalogFile["kind"]) => files.filter((file) => file.kind === kind);
  const [videos, audio, photos] = [of("video"), of("audio"), of("photo")];
  const part = (title: string, count: number, children: ReactNode) =>
    count > 0 && (
      <section>
        <h2>
          {title} <span className="number">{count}</span>
        </h2>
        {children}
      </section>
    );
  return (
    <>
      {part("Папки, албуми и плейлисти", lists.folders.length + lists.collections.length, <ul className="cards"><Lists {...lists} /></ul>)}
      {part(
        "Видеа",
        videos.length,
        <ul className="cards">
          {videos.map(({ id, name, folder }) => (
            <li key={id}>
              <VideoCard id={id} name={name} note={folders.get(folder)} />
            </li>
          ))}
        </ul>,
      )}
      {part(
        "Песни и записи",
        audio.length,
        <ul className="cards">
          {audio.map((file) => (
            <li key={file.id}>
              <AudioCard file={file} note={folders.get(file.folder) ?? ""} />
            </li>
          ))}
        </ul>,
      )}
      {part("Снимки", photos.length, <PhotoViewer photos={photos.map(({ id, name }) => ({ id, name }))} />)}
    </>
  );
}
