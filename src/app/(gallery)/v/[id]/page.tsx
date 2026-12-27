import { notFound } from "next/navigation";
import { getLibrary } from "@/lib/drive/client";
import { requireMember } from "@/lib/member";

// No loading.tsx above this page: a streamed response cannot answer 404.
export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const { id } = await params;
  const item = await getLibrary().getItem(id);
  if (item?.kind !== "video") notFound();

  return (
    <>
      <h1>{item.name}</h1>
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
