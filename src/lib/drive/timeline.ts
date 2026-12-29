import type { Catalog, CatalogFile } from "./catalog";

/** "2021-08-17"; without it, those whose day is not known. */
export type Day = { day?: string; photos: CatalogFile[] };
export type Month = { month?: number; days: Day[] };
/** Without a year: those nothing is known about. */
export type Year = { year?: number; months: Month[] };

type Taken = { year: number; month?: number; at: string };

/** "2021:08:17 17:07:55", as Drive gives it; a clock that was never set gives nothing. */
export function takenAt(time: string | null | undefined, now = new Date().getFullYear()): string | undefined {
  const [, year, month, day, rest] = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d:\d\d:\d\d)/.exec(time ?? "") ?? [];
  const known = Number(year) >= 1990 && Number(year) <= now && Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1;
  return known ? `${year}-${month}-${day} ${rest}` : undefined;
}

/** The month a folder's name speaks of, if it is of that year: "2021-08 Mela". */
function monthOf(name: string, year: number): number | undefined {
  const found = new RegExp(`(?<!\\d)${year}[-. ](0[1-9]|1[0-2])(?!\\d)`).exec(name);
  return found ? Number(found[1]) : undefined;
}

/** The photos of a month, already in order, day by day; the unknown day is last. */
function daysOf(photos: CatalogFile[]): Day[] {
  const days = new Map<string, CatalogFile[]>();
  for (const photo of photos) {
    const day = photo.taken?.slice(0, 10) ?? "";
    const others = days.get(day);
    if (others) others.push(photo);
    else days.set(day, [photo]);
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([day, photos]) => ({ day: day || undefined, photos }));
}

/**
 * Photos of the whole archive by the day they were taken, newest first. Where
 * the camera noted none, the photo stands in the month of its folder, after the days.
 */
export function timeline(catalog: Catalog, photos: CatalogFile[]): Year[] {
  const folders = new Map(catalog.folders.map((folder) => [folder.id, folder]));
  // The last day known in each folder.
  const lastDay = new Map<string, string>();
  for (const { folder, taken } of photos) {
    if (taken && taken > (lastDay.get(folder) ?? "")) lastDay.set(folder, taken);
  }

  function dayOf({ taken, folder, year }: CatalogFile): Taken | undefined {
    const near = lastDay.get(folder);
    const at = taken ?? (near && (!year || near.startsWith(String(year))) ? near : undefined);
    if (at) return { year: Number(at.slice(0, 4)), month: Number(at.slice(5, 7)), at };
    if (!year) return undefined;
    for (let up = folders.get(folder); up; up = folders.get(up.parent)) {
      const month = monthOf(up.name, year);
      if (month) return { year, month, at: "" };
    }
    return { year, at: "" };
  }

  const years = new Map<number, Map<number, { photo: CatalogFile; at: string }[]>>();
  for (const photo of photos) {
    // 0 stands for what is not known, and so comes last.
    const { year = 0, month = 0, at = "" } = dayOf(photo) ?? {};
    const months = years.get(year) ?? new Map<number, { photo: CatalogFile; at: string }[]>();
    years.set(year, months);
    months.set(month, [...(months.get(month) ?? []), { photo, at }]);
  }
  const falling = <T>(map: Map<number, T>) => [...map].sort(([a], [b]) => b - a);
  return falling(years).map(([year, months]) => ({
    year: year || undefined,
    months: falling(months).map(([month, all]) => ({
      month: month || undefined,
      days: daysOf(all.sort((a, b) => b.at.localeCompare(a.at)).map(({ photo }) => photo)),
    })),
  }));
}
