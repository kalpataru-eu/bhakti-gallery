import { inflateRawSync } from "node:zlib";
import type { sheets_v4 } from "@googleapis/sheets";

/** The tab with everyone, and its columns by the start of their headings. */
const TAB = "Бхакти";
const EMAIL = "и-мейл";
const HEADINGS = {
  name: "Духовно име",
  civil_name: "Име, фамилия",
  phone: "Мобилен телефон",
  birthday: "Рожден ден",
  home: "Местоживеене",
  initiated: "Посвещение",
  second_initiation: "Бр.посвещение",
  shiksha: "Шикша",
  service: "Служене",
  work: "Материални дейности",
};
export type Detail = keyof typeof HEADINGS;
export const DETAILS = Object.keys(HEADINGS) as Detail[];
export type Student = { emails: string[]; photo?: Buffer } & Partial<Record<Detail, string>>;

/** The type of a picture by its first bytes; anything else is not taken. */
export function pictureType(bytes: Uint8Array): "image/jpeg" | "image/png" | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  return undefined;
}

/** The files of a zip, unpacked when asked for. */
export function readZip(zip: Buffer): Map<string, () => Buffer> {
  const entries = new Map<string, () => Buffer>();
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("Not a zip");
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    entries.set(zip.toString("utf8", at + 46, at + 46 + nameLength), () => {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const bytes = zip.subarray(start, start + packed);
      return method === 0 ? bytes : inflateRawSync(bytes);
    });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}

const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? "";

/** The pictures of a tab in an .xlsx, by the row (from 1) they lie on. */
export function picturesByRow(xlsx: Buffer, tab: string): Map<number, Buffer> {
  const files = readZip(xlsx);
  const text = (name: string) => files.get(name)?.().toString("utf8") ?? "";
  /** What a file refers to: reference id to full name in the zip. */
  const links = (name: string) => {
    const cut = name.lastIndexOf("/") + 1;
    const tags = text(`${name.slice(0, cut)}_rels/${name.slice(cut)}.rels`).match(/<Relationship\b[^>]*>/g) ?? [];
    return new Map(
      tags.map((tag) => [
        attribute(tag, "Id"),
        new URL(attribute(tag, "Target"), `file:///${name}`).pathname.slice(1),
      ]),
    );
  };
  const book = "xl/workbook.xml";
  const sheet = (text(book).match(/<sheet\b[^>]*>/g) ?? []).find((tag) => attribute(tag, "name") === tab);
  const sheetName = sheet && links(book).get(attribute(sheet, "r:id"));
  const pictures = new Map<number, Buffer>();
  for (const drawing of sheetName ? links(sheetName).values() : []) {
    if (!drawing.startsWith("xl/drawings/")) continue;
    const media = links(drawing);
    for (const [anchor] of text(drawing).matchAll(/<xdr:(oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/xdr:\1>/g)) {
      const row = Number(/<xdr:from>[\s\S]*?<xdr:row>(\d+)</.exec(anchor)?.[1] ?? NaN) + 1;
      const file = media.get(/r:embed="([^"]+)"/.exec(anchor)?.[1] ?? "");
      const bytes = file ? files.get(file)?.() : undefined;
      if (row && bytes && pictureType(bytes)) pictures.set(row, bytes);
    }
  }
  return pictures;
}

/** 0 is A, 26 is AA. */
const letter = (column: number): string =>
  (column >= 26 ? letter(Math.floor(column / 26) - 1) : "") + String.fromCharCode(65 + (column % 26));

const tidy = (cell: unknown) => String(cell ?? "").replace(/\s+/g, " ").trim();

/** Everyone in the students' sheet who has an address there. `xlsx` is the same sheet exported. */
export async function readStudents(
  api: sheets_v4.Sheets,
  spreadsheetId: string,
  xlsx: () => Promise<Buffer>,
): Promise<Student[]> {
  const options = { timeout: 15_000 };
  const first = await api.spreadsheets.values.get({ spreadsheetId, range: `'${TAB}'!1:1` }, options);
  const headings = (first.data.values?.[0] ?? []).map((cell) => tidy(cell).toLowerCase());
  const wanted = Object.entries({ emails: EMAIL, ...HEADINGS }).flatMap(([field, heading]) => {
    const column = headings.findIndex((cell) => cell.startsWith(heading.toLowerCase()));
    return column < 0 ? [] : [{ field, column }];
  });
  if (!wanted.some(({ field }) => field === "emails")) throw new Error("No address column");
  const ranges = wanted.map(({ column }) => `'${TAB}'!${letter(column)}2:${letter(column)}`);
  const [{ data }, pictures] = await Promise.all([
    api.spreadsheets.values.batchGet({ spreadsheetId, majorDimension: "COLUMNS", ranges }, options),
    xlsx().then((bytes) => picturesByRow(bytes, TAB)),
  ]);
  const columns = new Map(wanted.map(({ field }, i) => [field, data.valueRanges?.[i].values?.[0] ?? []]));
  return columns.get("emails")!.flatMap((cell, i) => {
    const emails = String(cell).toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/g);
    if (!emails) return [];
    const student: Student = { emails: [...new Set(emails)], photo: pictures.get(i + 2) };
    for (const field of DETAILS) {
      const value = tidy(columns.get(field)?.[i]).slice(0, 500).trim();
      if (value) student[field] = value;
    }
    return [student];
  });
}
