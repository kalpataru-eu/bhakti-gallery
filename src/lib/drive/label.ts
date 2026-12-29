import { fileTitle } from "./types";

export const SERIES = {
  gita: { short: "ГК", name: "Гита курс" },
  sunday: { short: "НП", name: "Неделна програма" },
} as const;

export type Label = { title: string; series?: keyof typeof SERIES; date?: string };

// Only a whole date with a four-digit year: "1.10.13" is a verse.
const DATE =
  /(?<![\p{L}\d.\-_])(?:((?:19|20)\d\d)([.\- ])(\d\d?)\2(\d\d?)|(\d\d?)\.(\d\d?)\.((?:19|20)\d\d))(?![\p{L}\d]|[.\-_]\d)/u;
// What may stand before a date that is taken out: a number and one word, as in "02. Gurudev".
const LEAD = /^(?:\d+\.\s*)?(?:\p{L}+\s*)?$/u;
const HOUR = /^(\p{L}+\s+)?(?:(\d{1,2})\s*([AА]|[PР])[MМ]|([AА]|[PР])[MМ]\s*(\d{1,2}))$/iu;

function dateIn(text: string) {
  const found = DATE.exec(text);
  if (!found) return null;
  const [year, month, day] = [found[1] ?? found[7], found[3] ?? found[6], found[4] ?? found[5]].map(Number);
  const real = new Date(Date.UTC(year, month - 1, day));
  if (real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) return null;
  const two = (number: number) => String(number).padStart(2, "0");
  return { date: `${two(day)}.${two(month)}.${year}`, at: found.index, end: found.index + found[0].length };
}

/** The day a name speaks of, "2021-08-17": also from "20241025". */
export function dayIn(name: string): string | undefined {
  const whole = fileTitle(name);
  const plain = dateIn(whole) ?? dateIn(whole.replace(/(?<!\d)((?:19|20)\d\d)(\d\d)(\d\d)(?!\d)/, " $1.$2.$3 "));
  return plain?.date.split(".").reverse().join("-");
}

/** "БССМ 18 PM" says only when it was. */
function withHour(text: string): string {
  const found = HOUR.exec(text);
  if (!found) return text;
  const said = Number(found[2] ?? found[5]);
  if (said > 23) return text;
  const after = /[PР]/iu.test(found[3] ?? found[4]);
  const hour = said > 12 ? said : (said % 12) + (after ? 12 : 0);
  return `${found[1] ? `${found[1].trim()}, ` : ""}${hour} ч.`;
}

/** The parts of a video's file name, for its card. The file keeps its name. */
export function labelOf(name: string): Label {
  const whole = fileTitle(name);
  const sign = /^\s*(?:([ГG][КK])|[НH]П)(?!\p{L})\s*/u.exec(whole);
  const series = sign ? (sign[1] ? "gita" : "sunday") : undefined;
  let title = sign ? whole.slice(sign[0].length) : whole;
  const found = dateIn(title);
  if (found) {
    const [before, after] = [title.slice(0, found.at), title.slice(found.end)];
    if (LEAD.test(before) || !after.trim()) {
      title = `${before.trim()} ${after.replace(/^[\s\-–_,.:]+/u, "")}`.trim().replace(/[\s\-–_,:]+$/u, "");
      title = withHour(title);
    }
  }
  if (!/\p{L}/u.test(title)) title = [series && SERIES[series].name, title].filter(Boolean).join(" ");
  // Nothing but numbers is no name.
  return { title: /\p{L}/u.test(title) ? title : whole, series, date: found?.date };
}
