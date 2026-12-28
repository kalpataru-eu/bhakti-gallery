import Link from "next/link";
import type { CatalogFile, CatalogFolder } from "@/lib/drive/catalog";
import { driveViewUrl, fileTitle, thumbUrl } from "@/lib/drive/types";
import { Icon } from "./Icon";

const COUNTED = ["photo", "video", "audio"] as const;
const LABEL = { photo: "снимки", video: "видео", audio: "аудио" };

/** Drive's picture; for a video, a frame of it. */
function Thumb({ id }: { id: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- no bytes through our server
  return <img src={thumbUrl(id, 480)} alt="" loading="lazy" referrerPolicy="no-referrer" />;
}

type FolderProps = { href: string; name: string; known?: CatalogFolder };

export function FolderCard({ href, name, known }: FolderProps) {
  const counts = known ? COUNTED.filter((kind) => known.count[kind]) : [];
  const onlyAudio = counts.length === 1 && counts[0] === "audio";
  return (
    <Link className="card-link folder" href={href}>
      <span className="cover">
        <Icon name={onlyAudio ? "audio" : "folder"} />
        {known?.cover && <Thumb id={known.cover.id} />}
      </span>
      <span className="title">
        <Icon name="folder" />
        <span className="name">{name}</span>
      </span>
      {counts.length > 0 && (
        <span className="counts">
          {counts.map((kind) => (
            <span key={kind}>
              <Icon name={kind} />
              {known!.count[kind]} <span className="hidden">{LABEL[kind]}</span>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

export function VideoCard({ id, name, note }: { id: string; name: string; note?: string }) {
  return (
    <Link className="card-link film" href={`/v/${id}`}>
      <span className="cover">
        <Thumb id={id} />
        <span className="play">
          <Icon name="play" />
        </span>
        <span className="badge">Видео</span>
      </span>
      <span className="name">{fileTitle(name)}</span>
      {note && <span className="note">{note}</span>}
    </Link>
  );
}

export function AudioCard({ file, note }: { file: CatalogFile; note: string }) {
  const card = (
    <>
      <span className="cover">
        <Icon name="audio" />
        <span className="badge">Аудио</span>
      </span>
      <span className="name">{fileTitle(file.name)}</span>
      <span className="note">{note}</span>
    </>
  );
  return file.openInDrive ? (
    <a className="card-link film" href={driveViewUrl(file.id)} target="_blank" rel="noopener noreferrer">
      {card}
    </a>
  ) : (
    <Link className="card-link film" href={`/a/${file.id}?f=${file.folder}`} prefetch={false}>
      {card}
    </Link>
  );
}

/** New photos lead to their folder. */
export function PhotosCard({ file, name, count, note }: { file: CatalogFile; name: string; count: number; note: string }) {
  return (
    <Link className="card-link film" href={`/f/${file.folder}?type=photo`} prefetch={false}>
      <span className="cover">
        <Icon name="photo" />
        <Thumb id={file.id} />
        <span className="badge">{count === 1 ? "1 снимка" : `${count} снимки`}</span>
      </span>
      <span className="name">{name}</span>
      <span className="note">{note}</span>
    </Link>
  );
}
