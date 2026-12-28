import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { bookOf, chaptersOf } from "@/lib/drive/books";
import { withType, type MediaKind } from "@/lib/drive/types";

type BookProps = { title: string; book: string; now?: string; song?: { id: string; name: string } };

/** The way back to the shelf and the book. */
export function BookPath({ title, book, now, song }: BookProps) {
  return (
    <nav aria-label="Път">
      <ol className="crumbs">
        <li>
          <Link href="/books">Аудио книги</Link>
        </li>
        {(now || song) && (
          <li>
            <Link href={`/books/${book}`}>{title}</Link>
          </li>
        )}
        {song && (
          <li>
            <Link href={`/books/${song.id}`}>{song.name}</Link>
          </li>
        )}
      </ol>
    </nav>
  );
}

/** The way back from a player to the folders its file is in, if known. */
export async function folderPath(id: string, type?: MediaKind) {
  const catalog = await getCatalog();
  const file = catalog?.files.find((entry) => entry.id === id);
  if (!catalog || !file) return null;
  const inBook = file.kind === "audio" && bookOf(catalog, file.folder);
  if (inBook) {
    const { book, path } = inBook;
    // The last folder is the chapter being played; the one above it, a song.
    const above = path.at(-2);
    const song = above && chaptersOf(catalog, above.parent).find((piece) => piece.id === above.id);
    return (
      <BookPath
        title={book.title}
        book={book.folder.id}
        now={book.title}
        song={song && { id: song.id, name: song.label ?? song.title }}
      />
    );
  }
  const byId = new Map(catalog.folders.map((folder) => [folder.id, folder]));
  const path = [];
  for (let at = byId.get(file.folder); at; at = byId.get(at.parent)) path.unshift(at);
  return (
    <nav aria-label="Път">
      <ol className="crumbs">
        <li>
          <Link href={withType(type ? "/all" : "/", type)}>Начало</Link>
        </li>
        {path.map((folder) => (
          <li key={folder.id}>
            <Link href={withType(`/f/${folder.id}`, type)}>{folder.name}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
