import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { timeline } from "@/lib/drive/timeline";
import { MONTHS } from "@/lib/photo-info";
import { PhotoViewer, type PhotoSection } from "./PhotoViewer";
import { Pinch } from "./Pinch";
import { Scrubber } from "./Scrubber";

const NO_YEAR = "Без дата";
const WEEKDAYS = ["Неделя", "Понеделник", "Вторник", "Сряда", "Четвъртък", "Петък", "Събота"];
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** "Петък, 1 май 2021"; the year is left out while it lasts. For photos of no known day, as much as is known. */
function titleOf(day: string | undefined, month: number | undefined, year: number | undefined): string {
  if (!year) return NO_YEAR;
  if (day) {
    const date = new Date(`${day}T00:00:00Z`);
    const past = year === new Date().getFullYear() ? "" : ` ${year}`;
    return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}${past}`;
  }
  return month ? `${capital(MONTHS[month - 1])} ${year}, без записан ден` : `${year}, без записан месец`;
}

/** Of so few months the days stand at the edge, not the years. */
const FEW_MONTHS = 3;

/** What the edge says for a day of an album: "1 май", in short "1 май" or "1 сеп". */
function dayMark(day: string) {
  const date = Number(day.slice(8));
  const month = MONTHS[Number(day.slice(5, 7)) - 1];
  return { label: `${date} ${month} ${day.slice(0, 4)}`, year: `${date} ${month.slice(0, 3)}` };
}

/** Photos of the archive or of one folder in one long page, by the day they were taken. */
export function PhotoTimeline({ catalog, photos }: { catalog: Catalog; photos: CatalogFile[] }) {
  const years = timeline(
    catalog,
    photos.filter((photo) => !photo.openInDrive),
  );
  if (!years.length) return <p>Няма намерени снимки.</p>;
  const byDay = years.reduce((sum, { months }) => sum + months.length, 0) <= FEW_MONTHS;
  const sections: PhotoSection[] = years.flatMap(({ year, months }) =>
    months.flatMap(({ month, days }) =>
      days.map(({ day, photos }, i) => ({
        key: day ?? `${year} ${month}`,
        title: titleOf(day, month, year),
        count: photos.length,
        mark: byDay && day ? dayMark(day) : i ? undefined : { label: year ? (month ? `${MONTHS[month - 1]} ${year}` : String(year)) : NO_YEAR, year: year ? String(year) : "?" },
      })),
    ),
  );
  const all = years.flatMap(({ months }) => months.flatMap(({ days }) => days.flatMap(({ photos }) => photos)));
  return (
    <>
      <PhotoViewer photos={all.map(({ id, name, ratio }) => ({ id, name, ratio }))} sections={sections} />
      {sections.filter(({ mark }) => mark).length > 1 && <Scrubber />}
      <Pinch />
    </>
  );
}
