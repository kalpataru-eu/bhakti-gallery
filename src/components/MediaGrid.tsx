import Link from "next/link";
import { ROOT_ID } from "@/lib/drive/client";
import type { Item } from "@/lib/drive/types";
import { PhotoViewer } from "./PhotoViewer";

const HOME = "Начало";
const ICONS = { folder: "📁", photo: "🖼", video: "▶", audio: "♪" };

type Folder = { id: string; name: string };
type Props = {
  folder: Folder;
  crumbs: Folder[];
  items: Item[];
  next?: string;
  path: string;
  page?: string;
};

// The root is "Public" on Drive; members know it as the start page.
const title = ({ id, name }: Folder) => (id === ROOT_ID ? HOME : name);
const href = (id: string) => (id === ROOT_ID ? "/" : `/f/${id}`);

function Row({ item }: { item: Item }) {
  const label = (
    <>
      <span aria-hidden="true">{ICONS[item.kind]}</span>
      <span className="name">{item.name}</span>
    </>
  );
  if (item.openInDrive) {
    return (
      <a
        href={`https://drive.google.com/file/d/${item.id}/view`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {label}
        <span className="note">Отвори в Drive</span>
      </a>
    );
  }
  const route = { folder: "f", photo: "f", video: "v", audio: "a" }[item.kind];
  return <Link href={`/${route}/${item.id}`}>{label}</Link>;
}

function Rows({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <ul className="rows">
      {items.map((item) => (
        <li key={item.id}>
          <Row item={item} />
        </li>
      ))}
    </ul>
  );
}

export function MediaGrid({ folder, crumbs, items, next, path, page }: Props) {
  const folders = items.filter((item) => item.kind === "folder");
  const photos = items.filter((item) => item.kind === "photo" && !item.openInDrive);
  const files = items.filter((item) => !folders.includes(item) && !photos.includes(item));

  return (
    <>
      {crumbs.length > 0 && (
        <nav aria-label="Път">
          <ol className="crumbs">
            {crumbs.map((crumb) => (
              <li key={crumb.id}>
                <Link href={href(crumb.id)}>{title(crumb)}</Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <h1>{title(folder)}</h1>
      <Rows items={folders} />
      {photos.length > 0 && (
        <PhotoViewer
          // A new folder or page starts with the viewer closed.
          key={`${folder.id} ${page ?? ""}`}
          photos={photos.map(({ id, name }) => ({ id, name }))}
        />
      )}
      <Rows items={files} />
      {/* A page can hold nothing to show and still not be the last one. */}
      {!items.length && (
        <p>{next ? "На тази страница няма какво да се покаже." : "Тук още няма файлове."}</p>
      )}
      {next && (
        <Link className="more" href={`${path}?page=${encodeURIComponent(next)}`}>
          Още
        </Link>
      )}
    </>
  );
}
