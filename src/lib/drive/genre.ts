export const GENRES = ["lecture", "kirtan", "festival", "book", "other"] as const;
export type Genre = (typeof GENRES)[number];

export function parseGenre(value: unknown): Genre | undefined {
  return GENRES.find((genre) => genre === value);
}

// \b and \w know only Latin letters, so the word edges are spelled out.
const word = (parts: string) => new RegExp(`(?<!\\p{L})(?:${parts})`, "iu");

// Names of courses, scriptures and talks. "ГК" is the Gita course, "НП" a Sunday talk.
const BOOKS = /^\s*Книги(?!\p{L})/iu;
const COURSE = word("(?:ГК|ТСЦЖ|ПВО)(?!\\p{L})|гита курс");
const SUNDAY = word("НП(?!\\p{L})");
const LECTURE = word(
  "(?:БГ|ШБ|ЧЧ|BG|SB|CC)(?!\\p{L})|лекци|lecture|беседа|talks?(?!\\p{L})|topics?(?!\\p{L})|въпроси и отговори|" +
    "podcast|gita ?course|webinar|чаритамрита|бхагаватам|бхагавад|charitamrita|drop \\d",
);
// A recording named by its time of day: the morning or evening talk of a visit.
const TIMED = /(?<![\p{L}\d])(?:\d{1,2}(?:[.:]\d\d)? ?)?(?:[AА][MМ]|[PР][MМ])(?:\d{1,2})?(?!\p{L})|(?<!\p{L})(?:morning|evening|vecher|сутрин|вечер)(?!\p{L})/iu;
// "Бхаджан" also ends or begins devotees' names, hence the word's end.
const KIRTAN = word(
  "киртан(?:и|ът|а)?(?!\\p{L})|kirtans?(?!\\p{L})|бхаджан(?:и|ът|а)?(?!\\p{L})|bhajans?(?!\\p{L})|" +
    "мантра[ -]медитаци|mantra[ -]medita|chanting|singing|маха ?мантра(?!\\p{L})|maha ?mantra|арати(?!\\p{L})|ara?ti(?!\\p{L})",
);
// Not "Diwali": here it is the yoga studio where talks are held.
const FESTIVAL = word(
  "джанмащами|джанмаштами|janma[sš]h?tami|радхащами|радхаштами|radhash?tami|гаура[ -]?пурнима|gaura[ -]?purnima|" +
    "гуру[ -]?пурнима|guru[ -]?purnima|вяса[ -]?пуджа|vyasa[ -]?puja|ратха[ -]?ятра|ratha[ -]?yatra|" +
    "говардхана?[ -]?пуджа|govardhana?[ -]?puja|рама[ -]?навами|rama[ -]?navami|" +
    "джаянти|(?:gita)?jayanti|трайодаши|trayodashi|чатурдаши|chaturdashi|екадаши|ekadashi|абхишек|abhishek|" +
    "празник|festival",
);
// The day a saint came or left; in the course the same words are a chapter's subject.
const SAINTS_DAY = word("появяване(?:то)? на|(?:ден на )?раздяла|appearance|disappearance");

/** What a recording is, as far as its name and its folders' names tell. */
export function genresOf(name: string, folders: string): Genre[] {
  if (BOOKS.test(folders)) return ["book"];
  // A lesson about a festival or about kirtan is still a lesson.
  if (COURSE.test(name) || COURSE.test(folders)) return ["lecture"];
  const sunday = SUNDAY.test(name);
  const spoken = sunday || LECTURE.test(name);
  const found: Genre[] = [];
  const kirtan = !sunday && (KIRTAN.test(name) || KIRTAN.test(folders));
  if (spoken || (!kirtan && (LECTURE.test(folders) || TIMED.test(name)))) found.push("lecture");
  if (kirtan) found.push("kirtan");
  if (FESTIVAL.test(name) || FESTIVAL.test(folders) || SAINTS_DAY.test(name)) found.push("festival");
  return found.length ? found : ["other"];
}
