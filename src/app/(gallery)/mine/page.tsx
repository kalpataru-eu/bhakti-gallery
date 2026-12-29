import Link from "next/link";
import { Thumb } from "@/components/Cards";
import { Icon } from "@/components/Icon";
import { getCatalog } from "@/lib/catalog";
import { createCollections, present, type Collection } from "@/lib/collections";
import { query } from "@/lib/db";
import { requireMember } from "@/lib/member";
import { CreateForm } from "./create";

// The list of names is rebuilt after the response, within this limit.
export const maxDuration = 300;

const SECTIONS = [
  ["album", "Моите албуми", "Събирайте на едно място снимки и видеа от архива."],
  ["playlist", "Моите плейлисти", "Подредете записи, които да се пускат един след друг."],
] as const;

/** A member's own albums and playlists; nobody else sees them. */
export default async function MinePage() {
  const { email } = await requireMember();
  const [catalog, all] = await Promise.all([getCatalog(), createCollections(query).all(email)]);

  const card = ({ id, kind, name, files }: Collection) => {
    const here = catalog ? present(kind, files, catalog) : [];
    const count = catalog ? here.length : files.length;
    const playlist = kind === "playlist";
    return (
      <li key={id}>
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
      </li>
    );
  };

  return (
    <div className="mine">
      <h1>Моите</h1>
      <p>Виждате ги само вие.</p>
      {SECTIONS.map(([kind, title, hint]) => {
        const own = all.filter((one) => one.kind === kind);
        return (
          <section key={kind}>
            <h2>
              {title} {own.length > 0 && <span className="number">{own.length}</span>}
            </h2>
            {own.length ? <ul className="cards">{own.map(card)}</ul> : <p>{hint}</p>}
            <CreateForm kind={kind} />
          </section>
        );
      })}
    </div>
  );
}
