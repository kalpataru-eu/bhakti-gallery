/* eslint-disable @next/next/no-img-element -- small pictures, and Drive's own: no bytes through an image server */
import type { CSSProperties } from "react";
import { colorOf, isLight, lookOf, type Changed, type Portrait } from "@/lib/folder-looks";
import { thumbUrl } from "@/lib/drive/types";
import { SeriesSign } from "./VideoSigns";

/** The square of the picture that shows the face. */
function Part({ id, width, side, left, top }: Portrait) {
  const part = (pixels: number) => `${(pixels / side) * 100}%`;
  return (
    <img
      src={thumbUrl(id, width)}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      style={{ width: part(width), left: part(-left), top: part(-top) }}
    />
  );
}

/** The picture of a main folder: a sign (public/signs) or a face, on the colour it was given. */
export function FolderArt({ folder, changed }: { folder: string; changed?: Changed }) {
  const { sign, series, portrait } = lookOf(folder);
  const color = colorOf(folder, changed);
  return (
    <span className="cover art" data-light={isLight(color) || undefined} style={{ "--art": color } as CSSProperties}>
      <span className={portrait ? "art-face" : `art-sign ${series ?? ""}`.trim()}>
        {portrait ? (
          changed?.photo ? (
            <img className="whole" src={`/api/folder-photo/${folder}?v=${changed.photo}`} alt="" loading="lazy" />
          ) : (
            <Part {...portrait} />
          )
        ) : series ? (
          <span className="art-series">
            <SeriesSign series={series} />
          </span>
        ) : (
          <img src={`/signs/${sign}.png`} alt="" loading="lazy" />
        )}
      </span>
    </span>
  );
}
