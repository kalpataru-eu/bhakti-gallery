import { auth, drive } from "@googleapis/drive";
import { serviceAccount } from "../env";
import { upstashKV, type KV } from "../kv";
import { createLibrary } from "./library";
import { isDriveId, type DriveApi, type RawFile } from "./types";

/** The "Public" folder. Nothing outside it is ever shown. */
export const ROOT_ID = "11UtL96J_VNquozEXiqGXbsvCG5dSN-QY";
const CACHE_SECONDS = 15 * 60;
const PAGE_SIZE = 200;
const FIELDS = "id,name,mimeType,size,parents,trashed,shortcutDetails(targetId)";
const OPTIONS = { timeout: 10_000 };

export function googleDriveApi(): DriveApi {
  const client = drive({
    version: "v3",
    auth: new auth.JWT({
      ...serviceAccount(),
      scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    }),
  });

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

let library: ReturnType<typeof createLibrary> | undefined;

export function getLibrary() {
  library ??= createLibrary(cachedDriveApi(googleDriveApi(), upstashKV()), ROOT_ID);
  return library;
}
