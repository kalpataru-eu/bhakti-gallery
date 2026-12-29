import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { timeline } from "@/lib/drive/timeline";
import { MONTHS } from "@/lib/photo-info";
import { PhotoViewer, type PhotoSection } from "./PhotoViewer";

const NO_YEAR = "Без дата";
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Every photo in one long page, by the year and month it was taken. */
export function PhotoTimeline({ catalog, photos }: { catalog: Catalog; photos: CatalogFile[] }) {
  const years = timeline(
    catalog,
    photos.filter((photo) => !photo.openInDrive),
  );
  if (!years.length) return <p>Няма намерени снимки.</p>;
  const sections: PhotoSection[] = years.flatMap(({ year, months }) =>
    months.map(({ month, photos }, i) => ({
      key: `${year} ${month}`,
      year: i ? undefined : { id: `y${year ?? 0}`, label: year ? String(year) : NO_YEAR },
      title: month ? capital(MONTHS[month - 1]) : year && months.length > 1 ? "Без месец" : undefined,
      count: photos.length,
    })),
  );
  return (
    <>
      <PhotoViewer
        photos={years.flatMap(({ months }) => months.flatMap(({ photos }) => photos.map(({ id, name }) => ({ id, name }))))}
        sections={sections}
      />
      {years.length > 1 && (
        <nav className="rail" aria-label="Години">
          {years.map(({ year }) => (
            <a key={year ?? 0} href={`#y${year ?? 0}`} title={year ? undefined : NO_YEAR}>
              {year ?? "?"}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}
