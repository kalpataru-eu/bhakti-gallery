import Link from "next/link";
import type { CatalogFile } from "@/lib/drive/catalog";
import { labelOf } from "@/lib/drive/label";
import { fileTitle } from "@/lib/drive/types";
import { leftText, type Progress } from "@/lib/progress";
import { Thumb } from "./Cards";
import { ForgetButton } from "./ForgetButton";
import { Icon } from "./Icon";
import { VideoSigns } from "./VideoSigns";

export type Begun = Progress & { of: CatalogFile };

/** A strip of what was begun and not finished, to be moved sideways. */
export function ContinueCards({ entries }: { entries: Begun[] }) {
  return (
    <ul className="strip">
      {entries.map((entry) => {
        const { of, seconds, length } = entry;
        const video = of.kind === "video";
        const title = fileTitle(of.name);
        const label = video ? labelOf(of.name) : null;
        return (
          <li key={of.id}>
            <Link className="card-link film" href={video ? `/v/${of.id}` : `/a/${of.id}?f=${of.folder}`} prefetch={false}>
              <span className="cover">
                {video ? <Thumb id={of.id} /> : <Icon name="audio" />}
                {video && (
                  <span className="play">
                    <Icon name="play" />
                  </span>
                )}
                {label && <VideoSigns {...label} />}
                {length && (
                  <span className="done">
                    <span style={{ width: `${Math.min(100, (seconds / length) * 100)}%` }} />
                  </span>
                )}
              </span>
              <span className="name">{label?.title ?? title}</span>
              <span className="note">{leftText(entry)}</span>
            </Link>
            <ForgetButton file={of.id} title={title} />
          </li>
        );
      })}
    </ul>
  );
}
