import Link from "next/link";
import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { monthsByName } from "@/lib/drive/months";
import { driveViewUrl, fileTitle, withType, type MediaKind } from "@/lib/drive/types";
import { FileHeart } from "./FileHeart";
import { Icon } from "./Icon";
import { PickAll, PickButton } from "./Picking";
import { Scrubber } from "./Scrubber";

type Names = Map<string, string>;

/** Recordings one below the other, each with the folder it is in. */
export function AudioRows({ files, names, type }: { files: CatalogFile[]; names: Names; type?: MediaKind }) {
  const own = files.filter((file) => !file.openInDrive).map(({ id }) => id);
  return (
    <>
      {own.length > 0 && <PickAll kind="playlist" files={own} what="записи" />}
      <ul className="rows">
        {files.map((file) => {
          const label = (
            <>
              <Icon name="audio" />
              <span className="name">
                {fileTitle(file.name)}
                <small>{names.get(file.folder)}</small>
              </span>
            </>
          );
          return (
            <li key={file.id}>
              {file.openInDrive ? (
                <a href={driveViewUrl(file.id)} target="_blank" rel="noopener noreferrer">
                  {label}
                  <span className="note">Отвори в Drive</span>
                </a>
              ) : (
                <>
                  <Link href={withType(`/a/${file.id}?f=${file.folder}`, type)} prefetch={false}>
                    {label}
                  </Link>
                  <FileHeart id={file.id} name={fileTitle(file.name)} />
                  <PickButton kind="playlist" id={file.id} title={fileTitle(file.name)} />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Recordings in one long page by month, the years at the edge, as with the videos. */
export function AudioTimeline({ catalog, files, names, type }: { catalog: Catalog; files: CatalogFile[]; names: Names; type?: MediaKind }) {
  const months = monthsByName(catalog, files);
  return (
    <>
      {months.map(({ label, year, files }) => (
        <section key={label} className="album-year">
          <h2 data-mark={label} data-year={year}>
            {label} <span className="number">{files.length}</span>
          </h2>
          <AudioRows files={files} names={names} type={type} />
        </section>
      ))}
      {months.length > 1 && <Scrubber />}
    </>
  );
}
