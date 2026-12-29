"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { isLight } from "@/lib/folder-looks";
import { withType, type MediaKind } from "@/lib/drive/types";
import { Icon } from "./Icon";
import { SideHide } from "./ViewSwitch";

type Folder = { id: string; name: string; parent: string; /** Of a main folder. */ color?: string };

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
    /** Opening one closes the others beside it, so that the tree stays short. */
    const turn = (id: string, open: boolean) =>
      setToggled((all) => {
        const beside = open ? children.get(parent)!.map((folder) => [folder.id, false]) : [];
        return { ...all, ...Object.fromEntries(beside), [id]: open };
      });
    return (
      <ul>
        {children.get(parent)?.map(({ id, name, color }) => {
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
                    onClick={() => turn(id, !open)}
                  >
                    <Icon name="open" />
                  </button>
                ) : (
                  <span className="gap" />
                )}
                <Link
                  href={withType(`/f/${id}`, type)}
                  prefetch={false}
                  title={name}
                  aria-current={id === current ? "page" : undefined}
                  onClick={() => setShown(false)}
                >
                  {color ? (
                    <i className="folder-color" data-light={isLight(color) || undefined} style={{ "--art": color } as CSSProperties}>
                      <Icon name="folder" />
                    </i>
                  ) : (
                    <Icon name="folder" />
                  )}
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
      <SideHide label="папките" />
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
