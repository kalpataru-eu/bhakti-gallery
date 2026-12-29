import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { dayIn } from "@/lib/drive/label";
import { timeline } from "@/lib/drive/timeline";
import type { MediaKind } from "@/lib/drive/types";
import { MONTHS } from "@/lib/photo-info";
import { VideoCard } from "./Cards";
import { PickAll } from "./Picking";
import { Pinch } from "./Pinch";
import { Scrubber } from "./Scrubber";

const NO_YEAR = "Без дата";
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

type Props = { catalog: Catalog; videos: CatalogFile[]; names: Map<string, string>; type?: MediaKind };

/** Videos in one long page by the month they are of, the years at the edge, as with the photos. */
export function VideoTimeline({ catalog, videos, names, type }: Props) {
  // A video's day is written in its name.
  const dated = videos.map((video) => {
    const day = dayIn(video.name);
    return { ...video, taken: day && `${day} 00:00:00` };
  });
  const months = timeline(catalog, dated).flatMap(({ year, months }) =>
    months.map(({ month, days }) => ({
      label: !year ? NO_YEAR : month ? `${capital(MONTHS[month - 1])} ${year}` : `${year}, без записан месец`,
      year: year ? String(year) : "?",
      files: days.flatMap(({ photos }) => photos),
    })),
  );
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
