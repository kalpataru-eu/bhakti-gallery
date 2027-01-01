"use client";

import { useEffect, useRef } from "react";
import { fileTitle } from "@/lib/drive/types";
import { takeTap } from "@/lib/tapped-audio";
import { AddButton } from "./AddTo";
import { FileHeart } from "./FileHeart";
import { Icon } from "./Icon";
import { sameTracks, useListening, type Queue } from "./Listening";
import { PickAll, PickButton, usePicking } from "./Picking";

type Props = Queue & {
  start: number;
  /** Start at once, even if no link was tapped. Opened by its address, the browser refuses. */
  play?: boolean;
  /** Above the list. */
  title?: string;
};

/**
 * The recordings of a folder or a playlist. What plays is in the bar at the
 * bottom, which opens the large player. Recordings of another list go on
 * playing until one of these is started.
 */
export function AudioPlayer({ tracks, start, play = false, title: heading = "Записи в папката", left, from, page, search }: Props) {
  const now = useListening();
  const mine = !!now.queue && sameTracks(now.queue.tracks, tracks);
  const index = mine ? now.index : start;
  const playing = mine && now.playing;
  const list = useRef<HTMLOListElement>(null);
  const picking = usePicking("playlist");

  const go = (to: number) => (mine ? now.go(to) : now.start({ tracks, left, from, page, search }, to));

  // Once, as the page opens.
  const begin = useRef(() => {});
  useEffect(() => {
    begin.current = () => {
      if (takeTap(tracks[start].id) || (play && !now.queue)) now.start({ tracks, left, from, page, search }, start);
      // The first ones are in sight already.
      if (index > 3) list.current?.children[index]?.scrollIntoView({ block: "center" });
    };
  });
  useEffect(() => begin.current(), []);

  return (
    <section className="queue">
      <div className="heading">
        <h2>{heading}</h2>
        {picking ? (
          <PickAll kind="playlist" files={tracks.map(({ id }) => id)} what="записи" />
        ) : tracks.length > 1 && (
          <AddButton kind="playlist" files={tracks.map(({ id }) => id)} label="Добави всички" />
        )}
      </div>
      <ol className="tracks" ref={list}>
        {tracks.map(({ id, name, note }, i) => (
          <li key={id}>
            <button
              type="button"
              title={name}
              aria-current={i === index ? "true" : undefined}
              onClick={() => (mine && i === index ? now.toggle() : go(i))}
            >
              {i === index ? <Icon name={playing ? "pause" : "play"} /> : <span className="number">{i + 1}</span>}
              <span>
                {fileTitle(name)}
                {note && <small>{note}</small>}
              </span>
            </button>
            <FileHeart id={id} name={fileTitle(name)} />
            <PickButton kind="playlist" id={id} title={fileTitle(name)} />
          </li>
        ))}
      </ol>
    </section>
  );
}
