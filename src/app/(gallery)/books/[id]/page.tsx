import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCover } from "@/components/BookCover";
import { BookPath } from "@/components/FolderPath";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/catalog";
import { bookOf, chaptersOf, tracksOf } from "@/lib/drive/books";
import { fileTitle } from "@/lib/drive/types";
import { requireMember } from "@/lib/member";

export const maxDuration = 300;

/** A book, or one of its songs, by chapters. */
export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const { id } = await params;
  const catalog = await getCatalog();
  const found = catalog && bookOf(catalog, id);
  if (!found) notFound();

  const { title } = found.book;
  const parent = found.path.at(-2)?.id ?? found.book.folder.id;
  const here = found.path.length ? chaptersOf(catalog, parent).find((piece) => piece.id === id) : undefined;
  const name = here && (here.label ?? here.title);
  const pieces = chaptersOf(catalog, id);
  // Pieces that are in pieces themselves get a cover, chapters a line.
  const songs = pieces.filter((piece) => !piece.first);
  const chapters = pieces.filter((piece) => piece.first);
  const tracks = tracksOf(catalog, id);
  const start = tracks[0] ? `/a/${tracks[0].id}?f=${id}` : chapters[0] && `/a/${chapters[0].first}?f=${chapters[0].id}`;

  return (
    <>
      <BookPath title={title} book={found.book.folder.id} now={name} />
      <div className="book-page">
        <div className="book-side">
          <BookCover title={title} part={name} />
          {start && (
            <Link className="listen-now" href={start}>
              <Icon name="play" />
              Слушай от началото
            </Link>
          )}
        </div>
        <div className="content">
          <h1>{name ? `${title}, ${name}` : title}</h1>
          {chapters.length > 0 && (
            <ol className="chapters">
              {chapters.map((piece) => (
                <li key={piece.id}>
                  <Link href={`/a/${piece.first}?f=${piece.id}`} prefetch={false}>
                    <span className="number">{piece.number ?? <Icon name="audio" />}</span>
                    <span className="name">{piece.title || piece.label}</span>
                    <span className="number">{piece.count} зап.</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {songs.length > 0 && (
            <ul className="books">
              {songs.map((piece) => (
                <li key={piece.id}>
                  <Link href={`/books/${piece.id}`}>
                    <BookCover title={title} part={piece.label ?? piece.title} />
                    <span className="name">{piece.label ?? piece.title}</span>
                    <span className="under">Глави: {chaptersOf(catalog, piece.id).length}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {tracks.length > 0 && (
            <ol className="chapters">
              {tracks.map((track, i) => (
                <li key={track.id}>
                  <Link href={`/a/${track.id}?f=${id}`} prefetch={false}>
                    <span className="number">{i + 1}</span>
                    <span className="name">{fileTitle(track.name)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </>
  );
}
