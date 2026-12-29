import type { Catalog, Latest } from "@/lib/drive/catalog";
import { AudioCard, PhotosCard, VideoCard } from "./Cards";

const day = new Intl.DateTimeFormat("bg", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Sofia",
});

/** The newest entries, each with the day it was added and its theme; as a strip they are in one row, to be moved sideways. */
export function LatestCards({ catalog, entries, strip }: { catalog: Catalog; entries: Latest[]; strip?: boolean }) {
  const names = new Map(catalog.folders.map((folder) => [folder.id, folder.name.trim()]));
  return (
    <ul className={strip ? "strip" : "cards"}>
      {entries.map(({ file, added, photos }) => {
        const theme = file.theme && names.get(file.theme);
        const note = [day.format(new Date(added)), theme].filter(Boolean).join(" · ");
        return (
          <li key={file.id}>
            {photos ? (
              <PhotosCard file={file} name={names.get(file.folder) ?? "Снимки"} count={photos} note={note} />
            ) : file.kind === "video" ? (
              <VideoCard id={file.id} name={file.name} note={note} />
            ) : (
              <AudioCard file={file} note={note} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
