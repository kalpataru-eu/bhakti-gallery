import Link from "next/link";
import { AudioGroups } from "@/components/AudioGroups";
import { BookCover } from "@/components/BookCover";
import { getCatalog } from "@/lib/catalog";
import { chaptersOf, listBooks } from "@/lib/drive/books";
import { search } from "@/lib/drive/catalog";
import { requireMember } from "@/lib/member";

export const maxDuration = 300;

export default async function BooksPage() {
  await requireMember();
  const catalog = await getCatalog();
  if (!catalog) return <p>Списъкът на архива още се подготвя. Опитайте пак след минута.</p>;
  const books = listBooks(catalog);
  return (
    <>
      <h1>Аудио</h1>
      <AudioGroups
        now="book"
        counts={{ ...search(catalog, { words: "", kind: "audio" }).genres, book: books.length }}
        href={(group) => (group === "book" ? "/books" : `/all?type=audio${group ? `&genre=${group}` : ""}`)}
      />
      {!books.length && <p>Тук още няма аудио книги.</p>}
      <ul className="books">
        {books.map(({ folder, title }) => {
          const songs = chaptersOf(catalog, folder.id).filter(({ label }) => label?.startsWith("Песен")).length;
          return (
            <li key={folder.id}>
              <Link href={`/books/${folder.id}`}>
                <BookCover title={title} />
                <span className="name">{title}</span>
                <span className="under">{songs ? `${songs} песни` : `Записи: ${folder.count.audio}`}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
