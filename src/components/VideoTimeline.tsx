import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { monthsByName } from "@/lib/drive/months";
import type { MediaKind } from "@/lib/drive/types";
import { VideoCard } from "./Cards";
import { PickAll } from "./Picking";
import { Pinch } from "./Pinch";
import { Scrubber } from "./Scrubber";

type Props = { catalog: Catalog; videos: CatalogFile[]; names: Map<string, string>; type?: MediaKind };

/** Videos in one long page by the month they are of, the years at the edge, as with the photos. */
export function VideoTimeline({ catalog, videos, names, type }: Props) {
  const months = monthsByName(catalog, videos);
  return (
    <>
      {months.map(({ label, year, files }) => (
        <section key={label} className="album-year">
          <h2 data-mark={label} data-year={year}>
            {label} <span className="number">{files.length}</span>
          </h2>
          <PickAll kind="album" files={files.filter((file) => !file.openInDrive).map(({ id }) => id)} what="видеа" />
          <ul className="cards sized">
            {files.map((file) => (
              <li key={file.id}>
                <VideoCard id={file.id} name={file.name} note={names.get(file.folder)} type={type} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {months.length > 1 && <Scrubber />}
      <Pinch />
    </>
  );
}
