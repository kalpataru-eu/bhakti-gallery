import Link from "next/link";
import { present, type Collection } from "@/lib/collections";
import type { Catalog } from "@/lib/drive/catalog";
import { Thumb } from "./Cards";
import { Heart } from "./Heart";
import { Icon } from "./Icon";

/** A member's own album or playlist. */
export function CollectionCard({ collection, catalog }: { collection: Collection; catalog: Catalog | null }) {
  const { id, kind, name, files, favorite } = collection;
  const here = catalog ? present(kind, files, catalog) : [];
  const count = catalog ? here.length : files.length;
  const playlist = kind === "playlist";
  return (
    <>
      <Link className="card-link folder" href={`/mine/${id}`}>
        <span className="cover">
          <Icon name={playlist ? "audio" : "photo"} />
          {!playlist && here[0] && <Thumb id={here[0].id} />}
        </span>
        <span className="name">{name}</span>
        <span className="counts">
          {count ? `${count} ${playlist ? (count === 1 ? "запис" : "записа") : count === 1 ? "файл" : "файла"}` : "празен"}
        </span>
      </Link>
      <Heart what="collection" id={id} name={name} on={favorite} />
    </>
  );
}
