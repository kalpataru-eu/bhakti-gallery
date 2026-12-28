"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { withType, type MediaKind } from "@/lib/drive/types";
import { Icon } from "./Icon";

type Folder = { id: string; name: string; parent: string };

type Props = { folders: Folder[]; current: string; type?: MediaKind };

export function FolderTree({ folders, current, type }: Props) {
  // On a phone the tree is folded away behind this button.
  const [shown, setShown] = useState(false);
  // What the member opened or closed; else the way to the current folder is open.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const { children, path, rootId } = useMemo(() => {
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    const children = new Map<string, Folder[]>();
    for (const folder of folders) {
      const known = children.get(folder.parent);
      if (known) known.push(folder);
      else children.set(folder.parent, [folder]);
    }
    const path = new Set<string>();
    for (let at = byId.get(current); at; at = byId.get(at.parent)) path.add(at.id);
    const rootId = folders.find((folder) => !byId.has(folder.parent))?.parent;
    return { children, path, rootId };
  }, [folders, current]);

  function branch(parent: string) {
    return (
      <ul>
        {children.get(parent)?.map(({ id, name }) => {
          const inside = children.has(id);
          const open = inside && (toggled[id] ?? path.has(id));
          return (
            <li key={id}>
              <div className="node" data-current={id === current || undefined}>
                {inside ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`Подпапки на ${name}`}
                    onClick={() => setToggled((all) => ({ ...all, [id]: !open }))}
                  >
                    <Icon name="open" />
                  </button>
                ) : (
                  <span className="gap" />
                )}
                <Link
                  href={withType(`/f/${id}`, type)}
                  prefetch={false}
                  aria-current={id === current ? "page" : undefined}
                  onClick={() => setShown(false)}
                >
                  <Icon name="folder" />
                  <span>{name}</span>
                </Link>
              </div>
              {open && branch(id)}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <nav className="side" aria-label="Папки">
      <button type="button" className="side-toggle" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <Icon name="folder" />
        Всички папки
      </button>
      <div className="side-body tree" data-shown={shown || undefined}>
        {rootId && branch(rootId)}
      </div>
    </nav>
  );
}
