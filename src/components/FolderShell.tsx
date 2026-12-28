import type { ReactNode } from "react";
import type { Catalog } from "@/lib/drive/catalog";
import { FolderTree } from "./FolderTree";

type Props = { catalog: Catalog | null; current: string; children: ReactNode };

/** The folder tree beside a folder's contents. */
export function FolderShell({ catalog, current, children }: Props) {
  if (!catalog) return children;
  return (
    <div className="shell">
      <FolderTree
        current={current}
        folders={catalog.folders.map(({ id, name, parent }) => ({ id, name, parent }))}
      />
      <div className="content">{children}</div>
    </div>
  );
}
