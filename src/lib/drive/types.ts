export type Kind = "folder" | "photo" | "video" | "audio";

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

/** Drive's own thumbnail; the bytes go from Google to the browser. */
export function thumbUrl(id: string, width: number): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`;
}

export function driveViewUrl(id: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
}
