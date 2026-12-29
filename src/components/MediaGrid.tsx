import type { ReactNode } from "react";
import Link from "next/link";
import { ROOT_ID } from "@/lib/drive/client";
import {
  driveViewUrl,
  fileTitle,
  type Item,
  type MediaKind,
  type TypeFilter,
  withType,
} from "@/lib/drive/types";
import type { Catalog } from "@/lib/drive/catalog";
import type { FolderLooks } from "@/lib/folder-looks";
import { FolderCard, VideoCard } from "./Cards";
import { FileHeart } from "./FileHeart";
import { Heart } from "./Heart";
import { Icon } from "./Icon";
import { PhotoTimeline } from "./PhotoTimeline";
import { PhotoViewer } from "./PhotoViewer";
import { PickAll, PickButton } from "./Picking";
import { ViewSwitch } from "./ViewSwitch";

const HOME = "Начало";
const NOTHING = {
  photo: ["Тук няма снимки.", "Всички снимки в архива"],
  video: ["Тук няма видео.", "Всички видеа в архива"],
  audio: ["Тук няма аудио.", "Всичко аудио в архива"],
};

type Folder = { id: string; name: string };
type Props = {
  folder: Folder;
  crumbs: Folder[];
  items: Item[];
  next?: string;
  path: string;
  page?: string;
  filter?: TypeFilter;
  catalog?: Catalog | null;
  /** The folders with a heart; without it there are no hearts. */
  favorites?: string[] | null;
  /** For the start page: its folders have drawn pictures, with these changes. */
  looks?: FolderLooks;
  /** Shown above the folders. */
  lead?: ReactNode;
  /** Shown under the title. */
  note?: ReactNode;
};

// The root is "Public" on Drive; members know it as the start page.
const title = ({ id, name }: Folder) => (id === ROOT_ID ? HOME : name);
/** The start of a type is its own view, across the folders. */
const href = (id: string, type?: MediaKind) =>
  id === ROOT_ID ? withType(type ? "/all" : "/", type) : withType(`/f/${id}`, type);

type RowProps = { item: Item; folderId: string; type?: MediaKind };

function Row({ item, folderId, type }: RowProps) {
  const label = (
    <>
      <Icon name={item.kind} />
      <span className="name">{item.kind === "folder" ? item.name : fileTitle(item.name)}</span>
    </>
  );
  if (item.openInDrive) {
    return (
      <a
        href={driveViewUrl(item.id)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
        <span className="note">Отвори в Drive</span>
      </a>
    );
  }
  const route = { folder: "f", photo: "f", video: "v", audio: "a" }[item.kind];
  // A shortcut is listed under its target's id, so the audio queue needs
  // to be told which folder this is.
  const from = item.kind === "audio" ? `?f=${folderId}` : "";
  return (
    <>
      <Link href={withType(`/${route}/${item.id}${from}`, type)}>{label}</Link>
      {item.kind === "audio" && <FileHeart id={item.id} name={fileTitle(item.name)} />}
      {item.kind === "audio" && <PickButton kind="playlist" id={item.id} title={fileTitle(item.name)} />}
    </>
  );
}

function Rows({ items, folderId, type }: Omit<RowProps, "item"> & { items: Item[] }) {
  if (!items.length) return null;
  return (
    <ul className="rows">
      {items.map((item) => (
        <li key={item.id}>
          <Row item={item} folderId={folderId} type={type} />
        </li>
      ))}
    </ul>
  );
}

export function MediaGrid({ folder, crumbs, items, next, path, page, filter, catalog, favorites, looks, lead, note }: Props) {
  const type = filter?.kind;
  const pictures = type === "photo" || type === "video";
  const folders = items.filter((item) => item.kind === "folder");
  const photos = items.filter((item) => item.kind === "photo" && !item.openInDrive);
  const videos = items.filter((item) => item.kind === "video" && !item.openInDrive);
  const shown = new Set([...folders, ...photos, ...videos]);
  const files = items.filter((item) => !shown.has(item));
  const audio = files.filter((item) => item.kind === "audio" && !item.openInDrive);
  // Day by day, as all photos are; the list knows when each was taken.
  const noted = new Map(photos.length ? catalog?.files.map((file) => [file.id, file]) : []);
  const known = new Map(catalog?.folders.map((entry) => [entry.id, entry]));

  return (
    <>
      {crumbs.length > 0 && (
        <nav aria-label="Път">
          <ol className="crumbs">
            {crumbs.map((crumb) => (
              <li key={crumb.id}>
                <Link href={href(crumb.id, type)}>{title(crumb)}</Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="heading">
        <h1>{title(folder)}</h1>
        {favorites && folder.id !== ROOT_ID && (
          <Heart what="folder" id={folder.id} name={folder.name} on={favorites.includes(folder.id)} />
        )}
        {(photos.length > 0 || videos.length > 0 || (pictures && folders.length > 0)) && <ViewSwitch />}
      </div>
      {note}
      {filter && !filter.folders && (
        <p>Филтърът на папките още се подготвя — засега се виждат всички папки.</p>
      )}
      {lead}
      {lead && folders.length > 0 && <h2>Папки</h2>}
      {folders.length > 0 && (
        <ul className={pictures ? "cards sized" : "cards"}>
          {folders.map(({ id, name }) => (
            <li key={id}>
              <FolderCard href={withType(`/f/${id}`, type)} name={name} known={known.get(id)} type={type} art={looks && { folder: id, changed: looks[id] }} />
              {favorites && <Heart what="folder" id={id} name={name} on={favorites.includes(id)} />}
            </li>
          ))}
        </ul>
      )}
      {videos.length > 0 && <PickAll kind="album" files={videos.map(({ id }) => id)} what="видеа" />}
      {videos.length > 0 && (
        <ul className="cards sized">
          {videos.map(({ id, name }) => (
            <li key={id}>
              <VideoCard id={id} name={name} type={type} />
            </li>
          ))}
        </ul>
      )}
      {photos.length > 0 && catalog && (
        <div className="timeline">
          <PhotoTimeline
            key={`${folder.id} ${page ?? ""} ${type ?? ""}`}
            catalog={catalog}
            photos={photos.map(({ id, name }) => noted.get(id) ?? { id, name, kind: "photo", folder: folder.id })}
          />
        </div>
      )}
      {photos.length > 0 && !catalog && (
        <PhotoViewer
          // A new folder, page or filter starts with the viewer closed.
          key={`${folder.id} ${page ?? ""} ${type ?? ""}`}
          photos={photos.map(({ id, name }) => ({ id, name }))}
        />
      )}
      {audio.length > 0 && <PickAll kind="playlist" files={audio.map(({ id }) => id)} what="записи" />}
      <Rows items={files} folderId={folder.id} type={type} />
      {/* A page can hold nothing to show and still not be the last one. */}
      {!items.length && (
        <p>
          {type
            ? NOTHING[type][0]
            : next
              ? "На тази страница няма какво да се покаже."
              : "Тук още няма файлове."}
        </p>
      )}
      {!items.length && type && (
        <Link className="more" href={withType("/all", type)}>
          {NOTHING[type][1]}
        </Link>
      )}
      {next && (
        <Link className="more" href={`${path}?page=${encodeURIComponent(next)}`}>
          Още
        </Link>
      )}
    </>
  );
}
