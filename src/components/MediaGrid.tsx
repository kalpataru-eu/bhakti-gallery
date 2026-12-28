import type { ReactNode } from "react";
import Link from "next/link";
import { ROOT_ID } from "@/lib/drive/client";
import {
  driveViewUrl,
  fileTitle,
  type Item,
  type MediaKind,
  type TypeFilter,
} from "@/lib/drive/types";
import type { Catalog } from "@/lib/drive/catalog";
import { FolderCard, VideoCard } from "./Cards";
import { Icon } from "./Icon";
import { PhotoViewer } from "./PhotoViewer";

const HOME = "Начало";
const FILTERS: [kind: MediaKind | undefined, label: string][] = [
  [undefined, "Всички"],
  ["photo", "Снимки"],
  ["video", "Видео"],
  ["audio", "Аудио"],
];
const NOTHING = {
  photo: "Тук няма снимки.",
  video: "Тук няма видео.",
  audio: "Тук няма аудио.",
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
  /** Shown above the folders. */
  lead?: ReactNode;
};

// The root is "Public" on Drive; members know it as the start page.
const title = ({ id, name }: Folder) => (id === ROOT_ID ? HOME : name);
const withType = (path: string, type?: MediaKind) =>
  type ? `${path}?type=${type}` : path;
const href = (id: string, type?: MediaKind) =>
  withType(id === ROOT_ID ? "/" : `/f/${id}`, type);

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
  const to =
    item.kind === "folder" ? withType(`/f/${item.id}`, type) : `/${route}/${item.id}${from}`;
  return <Link href={to}>{label}</Link>;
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

export function MediaGrid({ folder, crumbs, items, next, path, page, filter, catalog, lead }: Props) {
  const type = filter?.kind;
  const folders = items.filter((item) => item.kind === "folder");
  const photos = items.filter((item) => item.kind === "photo" && !item.openInDrive);
  const videos = items.filter((item) => item.kind === "video" && !item.openInDrive);
  const shown = new Set([...folders, ...photos, ...videos]);
  const files = items.filter((item) => !shown.has(item));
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
      <h1>{title(folder)}</h1>
      <nav aria-label="Вид съдържание">
        <ul className="filter">
          {FILTERS.map(([kind, label]) => (
            <li key={label}>
              <Link href={withType(path, kind)} aria-current={kind === type ? "page" : undefined}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {filter && !filter.folders && (
        <p>Филтърът на папките още се подготвя — засега се виждат всички папки.</p>
      )}
      {lead}
      {lead && folders.length > 0 && <h2>Папки</h2>}
      {folders.length > 0 && (
        <ul className="cards">
          {folders.map(({ id, name }) => (
            <li key={id}>
              <FolderCard href={withType(`/f/${id}`, type)} name={name} known={known.get(id)} />
            </li>
          ))}
        </ul>
      )}
      {videos.length > 0 && (
        <ul className="cards">
          {videos.map(({ id, name }) => (
            <li key={id}>
              <VideoCard id={id} name={name} />
            </li>
          ))}
        </ul>
      )}
      {photos.length > 0 && (
        <PhotoViewer
          // A new folder, page or filter starts with the viewer closed.
          key={`${folder.id} ${page ?? ""} ${type ?? ""}`}
          photos={photos.map(({ id, name }) => ({ id, name }))}
        />
      )}
      <Rows items={files} folderId={folder.id} />
      {/* A page can hold nothing to show and still not be the last one. */}
      {!items.length && (
        <p>
          {type
            ? NOTHING[type]
            : next
              ? "На тази страница няма какво да се покаже."
              : "Тук още няма файлове."}
        </p>
      )}
      {next && (
        <Link className="more" href={`${path}?page=${encodeURIComponent(next)}`}>
          Още
        </Link>
      )}
    </>
  );
}
