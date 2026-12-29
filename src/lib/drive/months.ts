import { MONTHS } from "../photo-info";
import type { Catalog, CatalogFile } from "./catalog";
import { dayIn } from "./label";
import { timeline } from "./timeline";

const NO_YEAR = "Без дата";
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Videos or recordings by month, newest first; the day each is of is written in its name. */
export function monthsByName(catalog: Catalog, files: CatalogFile[]): { label: string; year: string; files: CatalogFile[] }[] {
  const dated = files.map((file) => {
    const day = dayIn(file.name);
    return { ...file, taken: day && `${day} 00:00:00` };
  });
  return timeline(catalog, dated).flatMap(({ year, months }) =>
    months.map(({ month, days }) => ({
      label: !year ? NO_YEAR : month ? `${capital(MONTHS[month - 1])} ${year}` : `${year}, без записан месец`,
      year: year ? String(year) : "?",
      files: days.flatMap(({ photos }) => photos),
    })),
  );
}
