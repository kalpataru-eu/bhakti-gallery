import type { ReactNode } from "react";
import type { Catalog } from "@/lib/drive/catalog";
import type { MediaKind } from "@/lib/drive/types";
import { colorOf, type FolderLooks } from "@/lib/folder-looks";
import { ROOT_ID } from "@/lib/drive/client";
import { FolderTree } from "./FolderTree";

type Props = { catalog: Catalog | null; current: string; type?: MediaKind; looks?: FolderLooks; children: ReactNode };

/** The folder tree beside a folder's contents. */
export function FolderShell({ catalog, current, type, looks = {}, children }: Props) {
  if (!catalog) return children;
  let folders = catalog.folders;
  if (type) {
    // Only folders that hold the type, and the way to the open one even if it holds none.
    const shown = new Set(catalog.kinds[type]);
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    for (let at = byId.get(current); at; at = byId.get(at.parent)) shown.add(at.id);
    folders = folders.filter((folder) => shown.has(folder.id));
  }
  return (
    <div className="shell">
      <FolderTree
        current={current}
        type={type}
        folders={folders.map(({ id, name, parent }) => ({
          id,
          name,
          parent,
          color: parent === ROOT_ID ? colorOf(id, looks[id]) : undefined,
        }))}
      />
      <div className="content">{children}</div>
    </div>
  );
}
