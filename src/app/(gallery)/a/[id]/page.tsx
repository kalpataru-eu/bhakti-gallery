import { notFound } from "next/navigation";
import { AudioPlayer } from "@/components/AudioPlayer";
import { getLibrary } from "@/lib/drive/client";
import { driveViewUrl } from "@/lib/drive/types";
import { env } from "@/lib/env";
import { requireMember } from "@/lib/member";

// No loading.tsx above this page: a streamed response cannot answer 404.
export default async function AudioPage({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const { id } = await params;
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

  const tracks = (await library.siblings(id))
    .filter((track) => !track.openInDrive)
    .map(({ id, name }) => ({ id, name }));
  // A shortcut's address is not its target's id, which the list holds.
  const start = tracks.findIndex((track) => track.id === item.id);

  return (
    <AudioPlayer
      // Another address is another list: start the player afresh.
      key={item.id}
      tracks={start < 0 ? [{ id: item.id, name: item.name }] : tracks}
      start={Math.max(start, 0)}
      apiKey={env("GOOGLE_API_KEY")}
    />
  );
}
