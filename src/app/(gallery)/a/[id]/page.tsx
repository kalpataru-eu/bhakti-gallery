import { notFound } from "next/navigation";
import { AudioPlayer } from "@/components/AudioPlayer";
import { folderPath } from "@/components/FolderPath";
import { getLibrary } from "@/lib/drive/client";
import { driveViewUrl, parseType } from "@/lib/drive/types";
import { begun, placesOf } from "@/lib/progress";
import { query } from "@/lib/db";
import { requireMember } from "@/lib/member";

// No loading.tsx above this page: a streamed response cannot answer 404.
type Props = {
  params: Promise<{ id: string }>;
  /** `f` is the folder the listener came from; not to be trusted. `play`: start at once. */
  searchParams: Promise<{ f?: string | string[]; type?: string | string[]; play?: string | string[] }>;
};

export default async function AudioPage({ params, searchParams }: Props) {
  const { email } = await requireMember();
  const [{ id }, { f, type, play }] = await Promise.all([params, searchParams]);
  const from = typeof f === "string" ? f : undefined;
  const library = getLibrary();
  const item = await library.getItem(id);
  if (item?.kind !== "audio") notFound();

  if (item.openInDrive) {
    return (
      <>
        <h1>{item.name}</h1>
        <a className="more" href={driveViewUrl(item.id)} target="_blank" rel="noopener noreferrer">
          Отвори в Drive
        </a>
      </>
    );
  }

  const tracks = (await library.siblings(id, from))
    .filter((track) => !track.openInDrive)
    .map(({ id, name }) => ({ id, name }));
  // A shortcut's address is not its target's id, which the list holds.
  const start = tracks.findIndex((track) => track.id === item.id);

  const left = placesOf(await begun(query, email), [item.id, ...tracks.map((track) => track.id)]);

  const folder = (await library.locate(item.id))?.folders.at(-1)?.name.trim();
  const search = new URLSearchParams({ ...(from && { f: from }), ...(typeof type === "string" && { type }) }).toString();
  const player = (
    <AudioPlayer
      // Another address is another list: start the player afresh.
      key={`${item.id} ${from ?? ""}`}
      tracks={start < 0 ? [{ id: item.id, name: item.name }] : tracks}
      start={Math.max(start, 0)}
      left={left}
      play={play === "1"}
      from={folder}
      title={folder}
      search={search}
    />
  );
  const path = await folderPath(item.id, parseType(type));
  return path ? (
    <>
      {path}
      {player}
    </>
  ) : (
    player
  );
}
