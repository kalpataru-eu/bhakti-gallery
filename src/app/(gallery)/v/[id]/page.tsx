import { notFound } from "next/navigation";
import { AddButton } from "@/components/AddTo";
import { VideoCard } from "@/components/Cards";
import { folderPath } from "@/components/FolderPath";
import { FolderShell } from "@/components/FolderShell";
import { getCatalog } from "@/lib/catalog";
import { getLibrary } from "@/lib/drive/client";
import { fileTitle, parseType } from "@/lib/drive/types";
import { upNext } from "@/lib/drive/up-next";
import { requireMember } from "@/lib/member";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
};

// No loading.tsx above this page: a streamed response cannot answer 404.
export default async function VideoPage({ params, searchParams }: Props) {
  await requireMember();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const type = parseType(query.type);
  const library = getLibrary();
  const item = await library.getItem(id);
  if (item?.kind !== "video") notFound();
  const catalog = await getCatalog();
  const folder = catalog?.files.find((file) => file.id === item.id)?.folder ?? "";
  const inFolder = (await library.siblings(item.id)).filter((video) => !video.openInDrive);
  const next = upNext(item.id, inFolder, catalog);

  return (
    <FolderShell catalog={catalog} current={folder} type={type}>
      {await folderPath(item.id, type)}
      <div className="heading">
        <h1 className="video-title">{fileTitle(item.name)}</h1>
        <AddButton key={item.id} kind="album" files={[item.id]} />
      </div>
      <div className="watch">
        {/* The ring turns behind the player and is covered once Drive has drawn it. */}
        <div className="video">
          <iframe
            // Another video is another frame: a changed address would add a step to "back".
            key={item.id}
            // Play was pressed on the way here. Opened by its address, the browser waits for a press.
            src={`https://drive.google.com/file/d/${encodeURIComponent(item.id)}/preview?autoplay=1`}
            title={item.name}
            allow="autoplay; fullscreen"
            allowFullScreen
          />
        </div>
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
