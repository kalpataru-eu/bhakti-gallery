import { SERIES, type Label } from "@/lib/drive/label";
import { Icon } from "./Icon";

/** On a video's picture: which series it is of, and its day. */
export function VideoSigns({ series, date }: Label) {
  return (
    <>
      {series && (
        <span className={`sign ${series}`} title={SERIES[series].name}>
          {series === "gita" ? <Icon name="book" /> : <span className="mahaprabhu" />}
          {SERIES[series].short}
        </span>
      )}
      {date && <span className="day">{date}</span>}
    </>
  );
}

/** The same in words, where the picture is too small for it. */
export function VideoWhen({ series, date }: Label) {
  const said = [series && SERIES[series].name, date].filter(Boolean).join(" · ");
  return said ? <span className="note when">{said}</span> : null;
}
