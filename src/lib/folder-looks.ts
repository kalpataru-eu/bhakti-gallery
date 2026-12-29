import type { Query } from "./db";
import type { SERIES } from "./drive/label";

const TIMEOUT_MS = 4_000;

export type Sign = "mridanga" | "pen" | "cap" | "mic" | "books" | "tent" | "camera" | "folder";
/** A square out of a picture on Drive; `side`, `left` and `top` are in its own pixels. */
export type Portrait = { id: string; width: number; side: number; left: number; top: number };
export type Look = { color: string; sign: Sign; series?: keyof typeof SERIES; portrait?: Portrait };

const TEACHER = "#b86200";
const teacher = (portrait: Portrait, color = TEACHER): Look => ({ color, sign: "folder", portrait });

/** The folders of the start page, by id: their names on Drive may change. */
const LOOKS: Record<string, Look> = {
  "1S2pnu8f5yNkaEQEiWHuGsxy-BLfE4lxI": { color: "#7a1a7f", sign: "mridanga" },
  "1LA5nw8GLP2NsonCNqCB0pfK3XwB-AG92": { color: "#04607c", sign: "pen" },
  "1B26TWdBUR8BWbesBNWdy5vKyDCGNQuNf": { color: "#4a5560", sign: "cap" },
  "1RW4Uqw8E-bnqLBDflEyBEEXrTUg7wz3u": { color: "#4a5560", sign: "folder", series: "gita" },
  "1s_8EeOuSiOIgOhng24me_oaacgJnPQjF": { color: "#1546ad", sign: "mic" },
  "1M94mClarRAMEAMuIOxHFDL2DdMhXxgxc": { color: "#35700f", sign: "books" },
  "1oBi8KZc2Sk26seryjrl0mxJg1qhocFUT": { color: "#f4d11f", sign: "tent" },
  "1r3B2e_S6LX4jvZb2O4XTkkWMAI5fqKjq": { color: "#b3350a", sign: "folder", series: "sunday" },
  "1p8Rf1Cr41lvEZWImraO7TyqYcFFZhLcx": { color: "#0b6b66", sign: "camera" },
  // Named after a person: a frame of a video in the folder.
  "1U7jR7XVxACc-AlD_i1am5h8_AeKD6amf": teacher({ id: "1Pz2r_ymasIEWAwoPmecajg2-HtLAEeVP", width: 1280, side: 230, left: 500, top: 365 }),
  "1ufx05EApz-7tlrJnC6YHnApPoSZCzzmq": teacher({ id: "1jW3F81UHA5_q6lovj2iPXBYZTkpwpjo0", width: 640, side: 160, left: 195, top: 2 }),
  "1HrcsS3LFa-Ul3Mk7TLU6DvegiE4eJGUS": teacher({ id: "1D_9eBqS5YETS7rLf0iqxc8IfyvW04Dil", width: 1080, side: 560, left: 250, top: 150 }, "#8c6a00"),
  "1E5D4VpGDHxobh6TyPZiR1kml0gnDsCld": teacher({ id: "1K8uhzOJY0U7qVNR4rdRq3out2qZJbunw", width: 640, side: 150, left: 160, top: 15 }),
  "16qpc53SMjindZmBf3KyAODr9meFAOlUS": teacher({ id: "1X92iSbMTDx_8BpxNzaCUFWinIsmTIcEM", width: 640, side: 180, left: 385, top: 2 }),
};
const OTHER: Look = { color: "#4a5560", sign: "folder" };

/** Offered to the admin first; any other colour can be picked too. */
export const COLORS = [
  "#4c1d9e", "#1546ad", "#04607c", "#0b6b66", "#04694d", "#35700f", "#8c6a00",
  "#b86200", "#b3350a", "#96142a", "#a80f50", "#7a1a7f", "#4a5560",
];

/** A folder that is new on the start page gets a plain folder. */
export const lookOf = (folder: string): Look => (Object.hasOwn(LOOKS, folder) ? LOOKS[folder] : OTHER);

export const isColor = (text: string) => /^#[0-9a-f]{6}$/.test(text);

/** White does not show on a light colour. */
export function isLight(color: string): boolean {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.4;
}

/** What an admin changed; `photo` tells one photo from the next. */
export type Changed = { color?: string; photo?: string };
export type FolderLooks = Record<string, Changed>;

/** The colour a main folder has now. */
export const colorOf = (folder: string, changed?: Changed) => changed?.color ?? lookOf(folder).color;

export const MAX_PHOTO = 300_000;
export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

export function createFolderLooks(query: Query) {
  // Null gives the folder its first one back. The caller has checked who asks.
  return {
    async all(): Promise<FolderLooks> {
      const rows = await query<{ folder: string; color: string | null; photo: string | null }>(
        "select folder, color, floor(extract(epoch from photo_at) * 1000)::text as photo from folder_looks",
        [],
        TIMEOUT_MS,
      );
      return Object.fromEntries(
        rows.map(({ folder, color, photo }) => [folder, { color: color ?? undefined, photo: photo ?? undefined }]),
      );
    },
    async photo(folder: string): Promise<Buffer | null> {
      const [row] = await query<{ photo: Buffer | null }>(
        "select photo from folder_looks where folder = $1",
        [folder],
        TIMEOUT_MS,
      );
      return row?.photo ?? null;
    },
    async setColor(by: string, folder: string, color: string | null): Promise<void> {
      await query(
        `insert into folder_looks (folder, color, set_by) values ($1, $2, $3)
         on conflict (folder) do update set color = excluded.color, set_by = excluded.set_by, set_at = now()`,
        [folder, color, by],
        TIMEOUT_MS,
      );
    },
    async setPhoto(by: string, folder: string, photo: Buffer | null): Promise<void> {
      await query(
        `insert into folder_looks (folder, photo, photo_at, set_by)
         values ($1, $2::bytea, case when $2::bytea is null then null else now() end, $3)
         on conflict (folder) do update
           set photo = excluded.photo, photo_at = excluded.photo_at, set_by = excluded.set_by, set_at = now()`,
        [folder, photo, by],
        TIMEOUT_MS,
      );
    },
  };
}

/** Without the database the folders keep their first looks. */
export async function folderLooks(query: Query): Promise<FolderLooks> {
  try {
    return await createFolderLooks(query).all();
  } catch (error) {
    console.error("folder looks: could not read", (error as Error).name);
    return {};
  }
}
