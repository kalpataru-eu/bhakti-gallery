import Link from "next/link";
import { notFound } from "next/navigation";
import { AudioPlayer } from "@/components/AudioPlayer";
import { VideoCard } from "@/components/Cards";
import { PhotoViewer } from "@/components/PhotoViewer";
import { FillButton } from "@/components/Picking";
import { ViewSwitch } from "@/components/ViewSwitch";
import { getCatalog } from "@/lib/catalog";
import { createCollections, mineHref, present } from "@/lib/collections";
import { query } from "@/lib/db";
import { begun, placesOf } from "@/lib/progress";
import { requireMember } from "@/lib/member";
import { Editor } from "./editor";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string | string[] }> };

/** One album or playlist of the member; someone else's is not found. */
export default async function CollectionPage({ params, searchParams }: Props) {
  const { email } = await requireMember();
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  const [found, catalog] = await Promise.all([createCollections(query).find(email, id), getCatalog()]);
  if (!found) notFound();
  const { kind, name } = found;
  const playlist = kind === "playlist";
  const files = catalog ? present(kind, found.files, catalog) : [];
  const left = playlist && files.length ? placesOf(await begun(query, email), found.files) : undefined;
  const editing = edit === "1";
  const photos = files.filter((file) => file.kind === "photo");
  const videos = files.filter((file) => file.kind === "video");
  const folders = new Map(catalog?.folders.map((folder) => [folder.id, folder.name.trim()]));
  const short = files.map(({ id, name, kind, folder }) => ({ id, name, kind, note: folders.get(folder) }));

  return (
    <div className="mine shell">
      <div className="content">
        <nav aria-label="Път">
          <ol className="crumbs">
            <li>
              <Link href={mineHref(kind)}>{playlist ? "Моите плейлисти" : "Моите албуми"}</Link>
            </li>
          </ol>
        </nav>
        <div className="heading">
          <h1>{name}</h1>
          {!playlist && !editing && files.length > 0 && <ViewSwitch />}
          {!editing && <FillButton kind={kind} id={id} name={name} have={found.files} />}
          <Link className="soft-button" href={editing ? `/mine/${id}` : `/mine/${id}?edit=1`}>
            {editing ? "Готово" : "Подреди и промени"}
          </Link>
        </div>
        {!catalog && <p>Списъкът на архива още се подготвя. Опитайте пак след минута.</p>}
        {editing ? (
          <Editor id={id} kind={kind} name={name} files={short} />
        ) : catalog && !files.length ? (
          <p>
            {playlist
              ? "Плейлистът е празен. Натиснете „Добави записи“, минете през папките и отбележете каквото искате."
              : "Албумът е празен. Натиснете „Добави снимки и видеа“, минете през папките и отбележете каквото искате."}
          </p>
        ) : playlist ? (
          files.length > 0 && <AudioPlayer key={id} tracks={short} start={0} left={left} from={name} page={`/mine/${id}`} title="Записи в плейлиста" />
        ) : (
          <>
            {videos.length > 0 && (
              <ul className="cards sized">
                {videos.map(({ id, name }) => (
                  <li key={id}>
                    <VideoCard id={id} name={name} />
                  </li>
                ))}
              </ul>
            )}
            {photos.length > 0 && <PhotoViewer photos={photos.map(({ id, name }) => ({ id, name }))} />}
          </>
        )}
      </div>
    </div>
  );
}
