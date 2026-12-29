import type { Query } from "./db";
import type { MediaKind } from "./drive/types";

const TIMEOUT_MS = 8_000;
/** Without a sign of life for so long, the next one begins another visit. */
const PAUSE_MIN = 30;

export type Visitor = {
  person: string;
  name: string | null;
  emails: string[];
  /** Null if they never came since it is counted. */
  last: Date | null;
  visits: number;
  seconds: number;
  /** Of the last visit. */
  stayed: number;
};
export type Watched = { file: string; times: number };

export function createStatistics(query: Query) {
  return {
    /** A sign of life: `seconds` more in this visit, or the start of a new one. */
    async visit(by: string, seconds: number): Promise<void> {
      await query(
        `with latest as (
           select id from visits where owner = $1 and last_at > now() - interval '${PAUSE_MIN} minutes'
           order by last_at desc limit 1),
         longer as (
           update visits set last_at = now(), seconds = visits.seconds + $2 from latest where visits.id = latest.id)
         insert into visits (owner, seconds) select $1, $2 where not exists (select 1 from latest)`,
        [by.toLowerCase(), seconds],
        TIMEOUT_MS,
      );
    },

    /** One more time each. Who it was is not kept. */
    async viewed(files: string[]): Promise<void> {
      if (!files.length) return;
      await query(
        `insert into views (file, times) select distinct file, 1 from unnest($1::text[]) as seen (file)
         on conflict (file, day) do update set times = views.times + 1`,
        [files],
        TIMEOUT_MS,
      );
    },

    /** Everyone in the list, the last to come first. For admins only. */
    visitors: () =>
      query<Visitor>(
        `select person, max(people.name) as name, array_agg(distinct members.email) as emails,
                max(last_at) as last, count(visits.id)::int as visits,
                coalesce(sum(visits.seconds), 0)::int as seconds,
                coalesce((array_agg(visits.seconds order by last_at desc nulls last))[1], 0) as stayed
         from members left join people using (person) left join visits on visits.owner = members.email
         where members.active
         group by person order by max(last_at) desc nulls last, max(people.name), min(members.email)`,
        [],
        TIMEOUT_MS,
      ),

    /** The most opened first; of the last `days`, or ever. */
    mostWatched: (days: number | null) =>
      query<Watched>(
        `select file, sum(times)::int as times from views
         where $1::int is null or day > current_date - $1::int
         group by file order by sum(times) desc, max(day) desc, file`,
        [days],
        TIMEOUT_MS,
      ),
  };
}

/** "3 ч 20 мин"; less than a minute is said so. */
export function spent(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return "под 1 мин";
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} ч`, minutes % 60 && `${minutes % 60} мин`].filter(Boolean).join(" ");
}

const day = new Intl.DateTimeFormat("bg", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Sofia" });
const time = new Intl.DateTimeFormat("bg", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Sofia" });

/** "днес, 15:40", "вчера, 09:05" or the date. */
export function when(at: Date, now = new Date()): string {
  const that = day.format(at);
  const label =
    that === day.format(now) ? "днес" : that === day.format(new Date(now.getTime() - 24 * 60 * 60 * 1000)) ? "вчера" : that;
  return `${label}, ${time.format(at)}`;
}

export const KINDS: [MediaKind, string][] = [
  ["video", "Видеа"],
  ["photo", "Снимки"],
  ["audio", "Аудио"],
];
