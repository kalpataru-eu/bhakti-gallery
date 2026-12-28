export type Kind = "folder" | "photo" | "video" | "audio";

export type MediaKind = Exclude<Kind, "folder">;

/** The `?type=` of a folder address; anything unknown means everything. */
export function parseType(value: unknown): MediaKind | undefined {
  return value === "photo" || value === "video" || value === "audio" ? value : undefined;
}

/** An address that keeps the chosen type. */
export const withType = (path: string, type?: MediaKind) =>
  type ? `${path}${path.includes("?") ? "&" : "?"}type=${type}` : path;

/** Narrows a folder listing to one kind of file. It only hides, never grants. */
export type TypeFilter = {
  kind: MediaKind;
  /** Folders known to hold the kind somewhere below; null while not yet known. */
  folders: ReadonlySet<string> | null;
};

export type Item = {
  id: string;
  name: string;
  kind: Kind;
  mimeType: string;
  size?: number;
  openInDrive: boolean;
};

/** A file as the Drive API returns it, limited to the fields we ask for. */
export type RawFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string | null;
  parents?: string[] | null;
  trashed?: boolean | null;
  shortcutDetails?: { targetId?: string | null } | null;
};

export interface DriveApi {
  get(id: string): Promise<RawFile | null>;
  list(
    folderId: string,
    pageToken?: string,
  ): Promise<{ files: RawFile[]; nextPageToken?: string }>;
}

/** Ids end up inside a Drive query, so nothing else is let through. */
export function isDriveId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

/** A file's name without its media extension, for headings and cards. */
export function fileTitle(name: string): string {
  const title = name.replace(/(\.(mp3|m4a|aac|wav|ogg|wma|mp4|mov|avi|3gp|mts|jpe?g|png|heic|heif))+$/i, "");
  return title.trim() || name;
}

/** Drive's own thumbnail; the bytes go from Google to the browser. */
export function thumbUrl(id: string, width: number): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`;
}

export function driveViewUrl(id: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
}
