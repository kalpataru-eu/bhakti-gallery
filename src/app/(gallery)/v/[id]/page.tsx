import { notFound } from "next/navigation";
import { after } from "next/server";
import { AddButton } from "@/components/AddTo";
import { VideoCard } from "@/components/Cards";
import { folderPath } from "@/components/FolderPath";
import { FileHeart } from "@/components/FileHeart";
import { FolderShell } from "@/components/FolderShell";
import { VideoPlayer } from "@/components/VideoPlayer";
import { getCatalog } from "@/lib/catalog";
import { getLibrary } from "@/lib/drive/client";
import { fileTitle, parseType } from "@/lib/drive/types";
import { soundOf } from "@/lib/drive/sound";
import { upNext } from "@/lib/drive/up-next";
import { query as ask } from "@/lib/db";
import { folderLooks } from "@/lib/folder-looks";
import { begun, placesOf } from "@/lib/progress";
import { requireMember } from "@/lib/member";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
};

// No loading.tsx above this page: a streamed response cannot answer 404.
export default async function VideoPage({ params, searchParams }: Props) {
  const { email } = await requireMember();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const type = parseType(query.type);
  const library = getLibrary();
  const item = await library.getItem(id);
  if (item?.kind !== "video") notFound();
  const [catalog, all, looks] = await Promise.all([getCatalog(), begun(ask, email), folderLooks(ask)]);
  const left = placesOf(all, [item.id]);
  const folder = catalog?.files.find((file) => file.id === item.id)?.folder ?? "";
  const inFolder = (await library.siblings(item.id)).filter((video) => !video.openInDrive);
  const sound = soundOf(item.id, item.name, catalog);
  // Its page asks Drive a dozen questions: answered now, it opens at once when pressed.
  if (sound) after(() => library.siblings(sound.id, sound.folder).catch(() => {}));
  const next = upNext(item.id, inFolder, catalog);

  return (
    <FolderShell catalog={catalog} current={folder} type={type} looks={looks}>
      {await folderPath(item.id, type)}
      <div className="heading">
        <h1 className="video-title">{fileTitle(item.name)}</h1>
        <FileHeart key={`heart ${item.id}`} id={item.id} name={fileTitle(item.name)} />
        <AddButton key={item.id} kind="album" files={[item.id]} />
      </div>
      <div className="watch">
        <VideoPlayer
          key={item.id}
          id={item.id}
          name={item.name}
          left={left[item.id] ?? 0}
          sound={sound && `/a/${sound.id}?f=${sound.folder}&play=1`}
        />
        {next.length > 0 && (
          <aside className="up-next" aria-label="Други видеа">
            <div>
              {next.map(({ title, videos }) => (
                <section key={title}>
                  <h2>{title}</h2>
                  <ul>
                    {videos.map(({ id, name }) => (
                      <li key={id}>
                        <VideoCard id={id} name={name} type={type} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </aside>
        )}
      </div>
    </FolderShell>
  );
}
