import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { timeline } from "@/lib/drive/timeline";
import { MONTHS } from "@/lib/photo-info";
import { PhotoViewer, type PhotoSection } from "./PhotoViewer";

const NO_YEAR = "Без дата";
const WEEKDAYS = ["Неделя", "Понеделник", "Вторник", "Сряда", "Четвъртък", "Петък", "Събота"];
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** "Петък, 1 май"; for photos of no known day only the month. */
function titleOf(day: string | undefined, month: number | undefined, others: boolean): string | undefined {
  if (day) {
    const date = new Date(`${day}T00:00:00Z`);
    return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  }
  return month ? `${capital(MONTHS[month - 1])}${others ? ", без записан ден" : ""}` : undefined;
}

/** Every photo in one long page, by the day it was taken. */
export function PhotoTimeline({ catalog, photos }: { catalog: Catalog; photos: CatalogFile[] }) {
  const years = timeline(
    catalog,
    photos.filter((photo) => !photo.openInDrive),
  );
  if (!years.length) return <p>Няма намерени снимки.</p>;
  const sections: PhotoSection[] = years.flatMap(({ year, months }) =>
    months
      .flatMap(({ month, days }) => days.map(({ day, photos }) => ({ key: day ?? `${year} ${month}`, title: titleOf(day, month, days.length > 1), count: photos.length })))
      .map((section, i) => ({
        ...section,
        title: section.title ?? (i ? "Без месец" : undefined),
        year: i ? undefined : { id: `y${year ?? 0}`, label: year ? String(year) : NO_YEAR },
      })),
  );
  const all = years.flatMap(({ months }) => months.flatMap(({ days }) => days.flatMap(({ photos }) => photos)));
  return (
    <>
      <PhotoViewer
        photos={all.map(({ id, name }) => ({ id, name }))}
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
