import Link from "next/link";
import { AudioGroups } from "@/components/AudioGroups";
import { PhotosCard, VideoCard } from "@/components/Cards";
import { FileHeart } from "@/components/FileHeart";
import { Icon } from "@/components/Icon";
import { PhotoTimeline } from "@/components/PhotoTimeline";
import { PhotoViewer } from "@/components/PhotoViewer";
import { PickAll, PickButton } from "@/components/Picking";
import { Scrubber } from "@/components/Scrubber";
import { SidePanel } from "@/components/SidePanel";
import { VideoTimeline } from "@/components/VideoTimeline";
import { ViewSwitch } from "@/components/ViewSwitch";
import { getCatalog } from "@/lib/catalog";
import { bookOf, chaptersOf, listBooks } from "@/lib/drive/books";
import { search, type CatalogFile } from "@/lib/drive/catalog";
import { GENRES, parseGenre, type Genre } from "@/lib/drive/genre";
import { driveViewUrl, fileTitle, parseType, withType, type MediaKind } from "@/lib/drive/types";
import { requireMember } from "@/lib/member";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const PER_PAGE = 60;
// Of each type, while no type is chosen.
const FEW = 12;
const TITLES: Record<MediaKind, string> = { photo: "Снимки", video: "Видео", audio: "Аудио" };
const GROUPS: Record<Genre, string> = {
  lecture: "Лекции",
  kirtan: "Бхаджани и киртани",
  festival: "Празници",
  book: "Книги",
  other: "Други",
};
const ORDER: MediaKind[] = ["video", "audio", "photo"];

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Everything in the archive by type, theme and year, across the folders. */
export default async function AllPage({ searchParams }: Props) {
  await requireMember();
  const params = await searchParams;
  const one = (name: string) => (typeof params[name] === "string" ? params[name] : "");
  const catalog = await getCatalog();
  if (!catalog) {
    return <p>Списъкът на архива още се подготвя. Опитайте пак след минута.</p>;
  }

  const kind = parseType(one("type"));
  // Photos all together by the time they were taken, unless asked for by folder.
  const byYear = kind === "photo" && one("by") !== "folders";
  const words = one("q").slice(0, 200);
  const themeId = one("theme");
  const names = new Map(catalog.folders.map((folder) => [folder.id, folder.name.trim()]));
  const theme = names.has(themeId) ? themeId : undefined;
  // Photos and videos have the years at the edge instead.
  const edge = kind === "photo" || kind === "video";
  const year = (!edge && Number(one("year"))) || undefined;
  // Photos are not sorted into these groups.
  const asked = parseGenre(one("genre"));
  const genre = kind === "photo" || (kind === "audio" && asked === "festival") ? undefined : asked;
  const found = search(catalog, { words, kind, theme, year, genre });
  // Photos are looked through by album: one card for each folder that holds some.
  const albums = new Map<string, CatalogFile[]>();
  if (kind === "photo") {
    for (const file of found.files) {
      const album = albums.get(file.folder);
      if (album) album.push(file);
      else albums.set(file.folder, [file]);
    }
  }
  // Newest year first, as the files are; those of no known year are last.
  const albumYears = new Map<number, [string, CatalogFile[]][]>();
  for (const album of albums) {
    const of = album[1][0].year ?? 0;
    albumYears.set(of, [...(albumYears.get(of) ?? []), album]);
  }
  // All albums and videos are on one page, for the years to lead to.
  const cards = edge ? 0 : found.files.length;
  const pages = Math.max(1, Math.ceil(cards / PER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(Number(one("page"))) || 1), pages);

  type Change = { type?: string; theme?: string; year?: string; genre?: string; page?: string; by?: string };
  const href = (change: Change) => {
    const next = new URLSearchParams();
    const all = { q: words, type: kind, theme, year: year && String(year), genre, by: byYear ? undefined : "folders", ...change };
    if (all.type === "photo") all.genre = undefined;
    else all.by = undefined;
    for (const [name, value] of Object.entries(all)) if (value) next.set(name, value);
    return `/all?${next}`;
  };
  // Of a book, the chapters that hold a match, not each verse.
  const chapters = () =>
    [...new Set(found.files.map((file) => file.folder))].slice(0, PER_PAGE).flatMap((id) => {
      const inBook = bookOf(catalog, id);
      if (!inBook) return [];
      const above = inBook.path.at(-2)?.id ?? inBook.book.folder.id;
      const piece = chaptersOf(catalog, above).find((one) => one.id === id);
      const label = [inBook.path.length > 1 && inBook.path.at(-2)!.name, piece?.label].filter(Boolean).join(", ");
      const first = found.files.find((file) => file.folder === id)!;
      return [{ id, first: first.id, name: piece?.title || inBook.book.title, note: label || inBook.book.title }];
    });
  const where = (file: CatalogFile) => names.get(file.folder);
  const parents = new Map(catalog.folders.map((folder) => [folder.id, folder.parent]));
  /** The folders above an album, as many are called just "2019" or "Снимки". */
  const above = (id: string) => {
    const path: string[] = [];
    for (let at = parents.get(id); at && names.has(at); at = parents.get(at)) path.unshift(names.get(at)!);
    return path.join(" / ");
  };

  const show = (type: MediaKind, files: CatalogFile[]) => {
    const own = files.filter((file) => !file.openInDrive).map(({ id }) => id);
    if (type === "photo") {
      return (
        <PhotoViewer
          key={`${words} ${theme} ${year} ${page}`}
          photos={files.filter((file) => !file.openInDrive).map(({ id, name }) => ({ id, name }))}
        />
      );
    }
    if (type === "video") {
      return (
        <>
          {own.length > 0 && <PickAll kind="album" files={own} what="видеа" />}
          <ul className="cards sized">
            {files.map((file) => (
              <li key={file.id}>
                <VideoCard id={file.id} name={file.name} note={where(file)} type={kind} />
              </li>
            ))}
          </ul>
        </>
      );
    }
    const rows = (
      <ul className="rows">
        {files.map((file) => {
          const label = (
            <>
              <Icon name="audio" />
              <span className="name">
                {fileTitle(file.name)}
                <small>{where(file)}</small>
              </span>
            </>
          );
          return (
            <li key={file.id}>
              {file.openInDrive ? (
                <a href={driveViewUrl(file.id)} target="_blank" rel="noopener noreferrer">
                  {label}
                  <span className="note">Отвори в Drive</span>
                </a>
              ) : (
                <>
                  <Link href={withType(`/a/${file.id}?f=${file.folder}`, kind)} prefetch={false}>
                    {label}
                  </Link>
                  <FileHeart id={file.id} name={fileTitle(file.name)} />
                  <PickButton kind="playlist" id={file.id} title={fileTitle(file.name)} />
                </>
              )}
            </li>
          );
        })}
      </ul>
    );
    return (
      <>
        {own.length > 0 && <PickAll kind="playlist" files={own} what="записи" />}
        {rows}
      </>
    );
  };

  const themes = catalog.folders.filter((folder) => found.themes.has(folder.id) || folder.id === theme);
  const total = found.kinds.photo + found.kinds.video + found.kinds.audio;
  const heading = words ? `Намерено за „${words}“` : kind ? TITLES[kind] : "Всичко в архива";

  const instead = found.instead.map(([typed, near]) => (
    <p key={typed}>
      Няма „{typed}“. Показано е за <strong>„{near}“</strong>.
    </p>
  ));
  const photoViews = kind === "photo" && (
    <ul className="filter" aria-label="Подредба">
      {(["", "folders"] as const).map((by) => (
        <li key={by}>
          <Link
            href={href({ by: by || undefined, page: undefined })}
            aria-current={byYear === !by ? "page" : undefined}
          >
            {by ? "Папки" : "Всички снимки"}
          </Link>
        </li>
      ))}
    </ul>
  );
  if (byYear) {
    return (
      <div className="timeline">
        <div className="heading">
          <h1>{heading}</h1>
          <ViewSwitch />
        </div>
        {instead}
        {photoViews}
        <PhotoTimeline key={`${words} ${theme}`} catalog={catalog} photos={found.files} />
      </div>
    );
  }

  return (
    <div className="shell">
      <SidePanel key={theme} label="Теми" now={theme ? names.get(theme)! : "всички"}>
        <ul className="themes">
          <li>
            <Link href={href({ theme: undefined })} aria-current={theme ? undefined : "true"}>
              <span>Всички теми</span>
            </Link>
          </li>
          {themes.map(({ id, name }) => (
            <li key={id}>
              <Link href={href({ theme: id })} aria-current={id === theme ? "true" : undefined}>
                <span>{name}</span>
                <span className="number">{found.themes.get(id) ?? 0}</span>
              </Link>
            </li>
          ))}
        </ul>
      </SidePanel>
      <div className="content">
        <div className="heading">
          <h1>{heading}</h1>
          {edge && found.files.length > 0 && <ViewSwitch />}
        </div>
        {instead}
        {photoViews}
        {kind === "audio" ? (
          <AudioGroups
            now={genre}
            // The shelf counts books, a search the verses that match.
            counts={words ? found.genres : { ...found.genres, book: listBooks(catalog).length }}
            href={(group) => (group === "book" && !words ? "/books" : href({ genre: group }))}
          />
        ) : (genre || GENRES.some((one) => one !== "other" && found.genres[one] > 0)) ? (
          <ul className="filter" aria-label="Група">
            <li>
              <Link href={href({ genre: undefined })} aria-current={genre ? undefined : "page"}>
                Всички
              </Link>
            </li>
            {GENRES.filter((one) => found.genres[one] || one === genre).map((one) => (
              <li key={one}>
                <Link href={one === "book" && !words ? "/books" : href({ genre: one })} aria-current={one === genre ? "page" : undefined}>
                  {GROUPS[one]} <span className="number">{found.genres[one]}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {!edge && (found.years.length > 1 || year) && (
          <ul className="years" aria-label="Година">
            <li>
              <Link href={href({ year: undefined })} aria-current={year ? undefined : "true"}>
                Всички години
              </Link>
            </li>
            {found.years.map(([value]) => (
              <li key={value}>
                <Link href={href({ year: String(value) })} aria-current={value === year ? "true" : undefined}>
                  {value}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!kind && found.folders.length > 0 && !theme && !year && !genre && (
          <>
            <h2>Папки</h2>
            <ul className="rows">
              {found.folders.slice(0, FEW).map(({ id, name }) => (
                <li key={id}>
                  <Link href={`/f/${id}`} prefetch={false}>
                    <Icon name="folder" />
                    <span className="name">{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {genre === "book" ? (
          <ul className="rows">
            {chapters().map(({ id, first, name, note }) => (
              <li key={id}>
                <Link href={`/a/${first}?f=${id}`} prefetch={false}>
                  <Icon name="book" />
                  <span className="name">
                    {name}
                    <small>{note}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : kind === "photo" ? (
          <>
            {[...albumYears].map(([of, list]) => (
              <section key={of} className="album-year">
                <h2 data-mark={of || "Без година"} data-year={of || "?"}>
                  {of || "Без година"}
                </h2>
                <ul className="cards sized">
                  {list.map(([id, photos]) => (
                    <li key={id}>
                      <PhotosCard
                        file={photos.find((photo) => !photo.openInDrive) ?? photos[0]}
                        name={names.get(id) ?? "Снимки"}
                        count={photos.length}
                        note={above(id)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {albumYears.size > 1 && <Scrubber />}
          </>
        ) : kind === "video" ? (
          <VideoTimeline catalog={catalog} videos={found.files} names={names} type={kind} />
        ) : kind
          ? show(kind, found.files.slice((page - 1) * PER_PAGE, page * PER_PAGE))
          : ORDER.filter((type) => found.kinds[type]).map((type) => (
              <section key={type}>
                <h2>
                  {TITLES[type]} <span className="number">{found.kinds[type]}</span>
                </h2>
                {show(type, found.files.filter((file) => file.kind === type).slice(0, FEW))}
                {found.kinds[type] > FEW && (
                  <Link className="more" href={href({ type })}>
                    Виж всички: {found.kinds[type]}
                  </Link>
                )}
              </section>
            ))}
        {!found.files.length && <p>Няма намерено. Опитайте с друга дума, тема или година.</p>}
        {!found.files.length && kind && total > 0 && (
          <Link className="more" href={href({ type: undefined })}>
            Виж в целия архив: {total}
          </Link>
        )}
        {kind && genre !== "book" && pages > 1 && (
          <nav className="pages" aria-label="Страници">
            {page > 1 ? <Link href={href({ page: String(page - 1) })}>‹ Предишна</Link> : <span />}
            <span>
              {page} от {pages}
            </span>
            {page < pages ? <Link href={href({ page: String(page + 1) })}>Следваща ›</Link> : <span />}
          </nav>
        )}
      </div>
    </div>
  );
}
