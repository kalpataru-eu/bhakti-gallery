/** What Drive, or the file itself, knows about a photo. */
export type PhotoDetails = {
  /** As cameras write it: "2021:08:17 17:07:55", in the time of the place. */
  time?: string;
  camera?: string;
  width?: number;
  height?: number;
  location?: { latitude: number; longitude: number };
};

/** What the panel shows; everything but the album may be missing. */
export type PhotoInfo = {
  date?: string;
  /** The date is only the year in the folder's name. */
  fromFolder?: boolean;
  place?: string;
  map?: string;
  album: { id: string; name: string };
  camera?: string;
  size?: string;
};

export const MONTHS = [
  "януари", "февруари", "март", "април", "май", "юни",
  "юли", "август", "септември", "октомври", "ноември", "декември",
];

/** "17 август 2021, 17:07". A camera whose clock was never set gives nothing. */
export function photoDate(time: string | undefined, now = new Date().getFullYear()): string | undefined {
  const found = /^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d)/.exec(time ?? "");
  if (!found) return undefined;
  const [year, month, day] = found.slice(1, 4).map(Number);
  if (year < 1970 || year > now || !MONTHS[month - 1] || day < 1 || day > 31) return undefined;
  return `${day} ${MONTHS[month - 1]} ${year}, ${found[4]}:${found[5]}`;
}

/** "NIKON CORPORATION" and "NIKON D5600" make "NIKON D5600". */
export function cameraName(make = "", model = ""): string | undefined {
  const brand = make.trim().split(/\s+/)[0];
  const name = model.trim();
  if (!name) return brand || undefined;
  if (!brand || name.toLowerCase().startsWith(brand.toLowerCase())) return name;
  return `${brand[0].toUpperCase()}${brand.slice(1)} ${name}`;
}

/**
 * The time and camera from the start of a JPEG (its EXIF block). Drive leaves
 * them out for some photos that do have them.
 */
export function readExif(bytes: Uint8Array): Pick<PhotoDetails, "time" | "camera"> {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint16(0) !== 0xffd8) return {};
    let at = 2;
    // Segment by segment to the one marked "Exif".
    while (view.getUint16(at) !== 0xffe1 || view.getUint32(at + 4) !== 0x45786966) {
      const marker = view.getUint16(at);
      if (marker >> 8 !== 0xff || marker === 0xffda) return {};
      at += 2 + view.getUint16(at + 2);
    }
    const start = at + 10;
    const little = view.getUint16(start) === 0x4949;
    const short = (offset: number) => view.getUint16(start + offset, little);
    const long = (offset: number) => view.getUint32(start + offset, little);
    const tags = (directory: number) =>
      new Map(Array.from({ length: short(directory) }, (_, i) => {
        const entry = directory + 2 + i * 12;
        return [short(entry), entry] as const;
      }));
    const text = (entry: number | undefined) => {
      if (entry === undefined || short(entry + 2) !== 2) return undefined;
      const length = long(entry + 4);
      const from = start + (length > 4 ? long(entry + 8) : entry + 8);
      if (length > 200 || from + length > bytes.length) return undefined;
      return new TextDecoder().decode(bytes.subarray(from, from + length)).split("\0")[0].trim() || undefined;
    };
    const main = tags(long(4));
    const inner = main.get(0x8769);
    const taken = inner === undefined ? undefined : text(tags(long(inner + 8)).get(0x9003));
    return { time: taken, camera: cameraName(text(main.get(0x010f)), text(main.get(0x0110))) };
  } catch {
    // Cut short or damaged: read past the end.
    return {};
  }
}
