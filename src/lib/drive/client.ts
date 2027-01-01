import { auth, drive } from "@googleapis/drive";
import { serviceAccount } from "../env";
import { memoryKV, upstashKV, type KV } from "../kv";
import { cameraName, readExif, type PhotoDetails } from "../photo-info";
import type { NamedFile } from "./catalog";
import { createCovers } from "./covers";
import { scanLent, withLent } from "./lent";
import { createLibrary } from "./library";
import { createTypeIndex, type ScanFile } from "./type-index";
import { isDriveId, type DriveApi, type RawFile } from "./types";

/** The "Public" folder. Nothing outside it is ever shown, but for the book covers and the lent books (`lent.ts`). */
export const ROOT_ID = "11UtL96J_VNquozEXiqGXbsvCG5dSN-QY";
/** "Admin/Covers": closed to the public, read by the service account only. */
const COVERS_ID = "16oADPMYNzkSlHiPgMww7WNrUDATFaAd1";
const CACHE_SECONDS = 15 * 60;
const PAGE_SIZE = 200;
const FIELDS = "id,name,mimeType,size,parents,trashed,shortcutDetails(targetId)";
const OPTIONS = { timeout: 10_000 };
// The camera writes its notes at the very start of a photo.
const EXIF_BYTES = 128 * 1024;
// A page of 1000 takes seconds.
const SCAN_OPTIONS = { timeout: 60_000 };

let jwt: InstanceType<typeof auth.JWT> | undefined;

// Kept, so that its access token is used again.
function googleAuth() {
  jwt ??= new auth.JWT({
    ...serviceAccount(),
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  return jwt;
}

function googleClient() {
  return drive({ version: "v3", auth: googleAuth() });
}

/**
 * A file's bytes as Drive answers them, the body unread. Check that the id may
 * be shown before calling. `signal` stops the transfer; the time limit covers
 * only the wait for the answer.
 */
export async function fetchMedia(
  id: string,
  range: string | null,
  signal: AbortSignal,
): Promise<Response> {
  if (!isDriveId(id)) throw new Error("Invalid Drive id");
  const { token } = await googleAuth().getAccessToken();
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    // Compressed bytes would not match the length and range we pass on.
    "accept-encoding": "identity",
  };
  if (range) headers.range = range;
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), OPTIONS.timeout);
  try {
    return await fetch(
      `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`,
      { headers, signal: AbortSignal.any([signal, late.signal]) },
    );
  } finally {
    clearTimeout(timer);
  }
}

/** What is noted in a photo. Check that the id may be shown before calling. */
export async function photoDetails(id: string, mimeType: string): Promise<PhotoDetails> {
  const { data } = await googleClient().files.get(
    { fileId: id, fields: "imageMediaMetadata", supportsAllDrives: true },
    OPTIONS,
  );
  const media = data.imageMediaMetadata ?? {};
  const turned = (media.rotation ?? 0) % 2 === 1;
  const { latitude, longitude } = media.location ?? {};
  const details: PhotoDetails = {
    time: media.time ?? undefined,
    camera: cameraName(media.cameraMake ?? "", media.cameraModel ?? ""),
    width: (turned ? media.height : media.width) ?? undefined,
    height: (turned ? media.width : media.height) ?? undefined,
    location: latitude != null && longitude != null ? { latitude, longitude } : undefined,
  };
  if (details.time || mimeType !== "image/jpeg") return details;
  try {
    const start = await fetchMedia(id, `bytes=0-${EXIF_BYTES - 1}`, AbortSignal.timeout(OPTIONS.timeout));
    if (start.status !== 206) {
      void start.body?.cancel().catch(() => {});
      return details;
    }
    const noted = readExif(new Uint8Array(await start.arrayBuffer()));
    return { ...details, time: noted.time, camera: details.camera ?? noted.camera };
  } catch (error) {
    console.error("photo: could not read the file", (error as Error).name);
    return details;
  }
}

/** Seconds; null while Drive has not worked it out. Check that the id may be shown before calling. */
export async function videoLength(id: string): Promise<number | null> {
  const { data } = await googleClient().files.get(
    { fileId: id, fields: "videoMediaMetadata(durationMillis)", supportsAllDrives: true },
    OPTIONS,
  );
  return Math.round(Number(data.videoMediaMetadata?.durationMillis ?? 0) / 1000) || null;
}

export function googleDriveApi(): DriveApi {
  const client = googleClient();

  return {
    async get(id) {
      try {
        const { data } = await client.files.get(
          { fileId: id, fields: FIELDS, supportsAllDrives: true },
          OPTIONS,
        );
        return data as RawFile;
      } catch (error) {
        // Also the answer for a file the service account may not see.
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    },
    async list(folderId, pageToken) {
      if (!isDriveId(folderId)) throw new Error("Invalid Drive id");
      const { data } = await client.files.list(
        {
          q: `'${folderId}' in parents and trashed=false`,
          orderBy: "folder,name_natural",
          pageSize: PAGE_SIZE,
          pageToken,
          fields: `nextPageToken,files(${FIELDS})`,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true,
        },
        OPTIONS,
      );
      return {
        files: (data.files ?? []) as RawFile[],
        nextPageToken: data.nextPageToken ?? undefined,
      };
    },
  };
}

/**
 * Every file and folder the service account can see, trashed ones left out, and
 * the lent books (`lent.ts`), which no search finds.
 * Takes about a minute, so it never runs inside a request.
 */
export async function scanDrive(): Promise<ScanFile[]> {
  const files = await listAll("trashed=false");
  const lent = await scanLent(files, googleDriveApi().get, (id) => listAll(`trashed=false and '${id}' in parents`));
  return files.concat(lent);
}

async function listAll(q: string): Promise<NamedFile[]> {
  const client = googleClient();
  const files: NamedFile[] = [];
  let pageToken: string | undefined;
  do {
    const { data } = await client.files.list(
      {
        q,
        corpora: "allDrives",
        pageSize: 1000,
        pageToken,
        fields: "nextPageToken,incompleteSearch,files(id,name,mimeType,createdTime,parents,shortcutDetails(targetId),imageMediaMetadata(time,width,height,rotation))",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      },
      SCAN_OPTIONS,
    );
    // A partial answer would hide folders that do hold something.
    if (data.incompleteSearch) throw new Error("Incomplete Drive search");
    files.push(...((data.files ?? []) as NamedFile[]));
    pageToken = data.nextPageToken ?? undefined;
  } while (pageToken);
  return files;
}

/**
 * Keeps answers for 15 minutes. Not Next's `unstable_cache`, which hands out an
 * expired entry while it refreshes it: a file taken out of the root could show
 * up long afterwards.
 */
export function cachedDriveApi(api: DriveApi, kv: KV): DriveApi {
  async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    // A failing store costs speed only; Drive still answers.
    try {
      const hit = await kv.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch (error) {
      console.error("Drive cache read failed", (error as Error).name);
    }
    const value = await load();
    try {
      await kv.set(key, JSON.stringify(value), CACHE_SECONDS);
    } catch (error) {
      console.error("Drive cache write failed", (error as Error).name);
    }
    return value;
  }

  return {
    get: (id) => cached(`drive:get:${id}`, () => api.get(id)),
    list: (folderId, pageToken = "") =>
      cached(`drive:list:${folderId}:${pageToken}`, () =>
        api.list(folderId, pageToken || undefined),
      ),
  };
}

let cachedApi: DriveApi | undefined;

function driveApi() {
  // Local work must not write to the live store's Drive cache.
  cachedApi ??= cachedDriveApi(
    googleDriveApi(),
    process.env.NODE_ENV === "development" ? memoryKV() : upstashKV(),
  );
  return cachedApi;
}

/** The folder a file is in, by the file list. Imported late: the list is built with this module. */
async function folderInList(id: string): Promise<string | undefined> {
  const [{ getCatalog }, { folderOf }] = await Promise.all([import("../catalog"), import("./catalog")]);
  const catalog = await getCatalog();
  return catalog ? folderOf(catalog, id) : undefined;
}

let library: ReturnType<typeof createLibrary> | undefined;

export function getLibrary() {
  library ??= createLibrary(withLent(driveApi(), folderInList), ROOT_ID);
  return library;
}

let covers: ReturnType<typeof createCovers> | undefined;

export function getCovers() {
  covers ??= createCovers(driveApi(), COVERS_ID);
  return covers;
}

let typeIndex: ReturnType<typeof createTypeIndex> | undefined;

export function getTypeIndex() {
  typeIndex ??= createTypeIndex(upstashKV(), scanDrive, ROOT_ID);
  return typeIndex;
}
