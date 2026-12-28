import { notFound } from "next/navigation";
import { folderPath } from "@/components/FolderPath";
import { getLibrary } from "@/lib/drive/client";
import { fileTitle, parseType } from "@/lib/drive/types";
import { requireMember } from "@/lib/member";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
};

// No loading.tsx above this page: a streamed response cannot answer 404.
export default async function VideoPage({ params, searchParams }: Props) {
  await requireMember();
  const [{ id }, { type }] = await Promise.all([params, searchParams]);
  const item = await getLibrary().getItem(id);
  if (item?.kind !== "video") notFound();

  return (
    <>
      {await folderPath(item.id, parseType(type))}
      <h1>{fileTitle(item.name)}</h1>
      <iframe
        className="video"
        src={`https://drive.google.com/file/d/${encodeURIComponent(item.id)}/preview`}
        title={item.name}
        allow="autoplay; fullscreen"
        allowFullScreen
      />
    </>
  );
}
