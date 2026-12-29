import Link from "next/link";
import type { CatalogFile, CatalogFolder } from "@/lib/drive/catalog";
import { driveViewUrl, fileTitle, thumbUrl, withType, type MediaKind } from "@/lib/drive/types";
import { labelOf } from "@/lib/drive/label";
import type { Changed } from "@/lib/folder-looks";
import { FileHeart } from "./FileHeart";
import { FolderArt } from "./FolderArt";
import { Icon } from "./Icon";
import { PickButton } from "./Picking";
import { VideoSigns, VideoWhen } from "./VideoSigns";

const COUNTED = ["photo", "video", "audio"] as const;
const LABEL = { photo: "снимки", video: "видео", audio: "аудио" };

/** Drive's picture; for a video, a frame of it. */
export function Thumb({ id }: { id: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- no bytes through our server
  return <img src={thumbUrl(id, 480)} alt="" loading="lazy" referrerPolicy="no-referrer" />;
}

type FolderProps = { href: string; name: string; known?: CatalogFolder; type?: MediaKind; art?: { folder: string; changed?: Changed } };

/** With `art` it has a drawn picture instead of a photo from inside. */
export function FolderCard({ href, name, known, type, art }: FolderProps) {
  const counts = known ? COUNTED.filter((kind) => known.count[kind] && (!type || kind === type)) : [];
  const onlyAudio = counts.length === 1 && counts[0] === "audio";
  return (
    <Link className="card-link folder" href={href}>
      {art ? (
        <FolderArt {...art} />
      ) : (
        <span className="cover">
          <Icon name={onlyAudio ? "audio" : "folder"} />
          {known?.cover && <Thumb id={known.cover.id} />}
        </span>
      )}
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

type VideoProps = { id: string; name: string; note?: string; type?: MediaKind };

export function VideoCard({ id, name, note, type }: VideoProps) {
  const label = labelOf(name);
  return (
    <>
      <Link className="card-link film" href={withType(`/v/${id}`, type)}>
        <span className="cover">
          <Thumb id={id} />
          <span className="play">
            <Icon name="play" />
          </span>
          <VideoSigns {...label} />
        </span>
        <span className="name">{label.title}</span>
        <VideoWhen {...label} />
        {note && <span className="note">{note}</span>}
      </Link>
      <FileHeart id={id} name={fileTitle(name)} />
      <PickButton kind="album" id={id} title={fileTitle(name)} />
    </>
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
    <>
      <Link className="card-link film" href={`/a/${file.id}?f=${file.folder}`} prefetch={false}>
        {card}
      </Link>
      <FileHeart id={file.id} name={fileTitle(file.name)} />
      <PickButton kind="playlist" id={file.id} title={fileTitle(file.name)} />
    </>
  );
}

/** An album: photos of one folder, and the way there. */
export function PhotosCard({ file, name, count, note }: { file: CatalogFile; name: string; count: number; note: string }) {
  return (
    <Link className="card-link film" href={`/f/${file.folder}?type=photo`} prefetch={false}>
      <span className="cover">
        <Icon name="photo" />
        {!file.openInDrive && <Thumb id={file.id} />}
        <span className="badge">{count === 1 ? "1 снимка" : `${count} снимки`}</span>
      </span>
      <span className="name">{name}</span>
      <span className="note">{note}</span>
    </Link>
  );
}
