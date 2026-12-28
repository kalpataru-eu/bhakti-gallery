"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { driveViewUrl, withType } from "@/lib/drive/types";
import type { PhotoInfo as Info } from "@/lib/photo-info";

/** What is known about the open photo. Keyed by the photo, so it starts empty for each. */
export function PhotoInfo({ id, onLeave }: { id: string; onLeave: () => void }) {
  const [info, setInfo] = useState<Info | "failed" | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/photo/${id}`, { signal: stop.signal })
      .then(async (response) => setInfo(response.ok ? await response.json() : "failed"))
      .catch(() => {
        if (!stop.signal.aborted) setInfo("failed");
      });
    return () => stop.abort();
  }, [id]);

  return (
    <aside className="info" id="photo-info" aria-label="За снимката">
      <h2>За снимката</h2>
      {!info && <span className="ring" role="status" aria-label="Зарежда" />}
      {info === "failed" && <p role="alert">Информацията не се зареди. Опитайте отново след малко.</p>}
      {info && info !== "failed" && (
        <dl>
          <dt>Дата на снимане</dt>
          <dd>
            {info.date ?? "не е записана"}
            {info.fromFolder && <small> (по името на папката)</small>}
          </dd>
          <dt>Място</dt>
          <dd>
            {info.place ?? (info.map ? "" : "не е записано")}{" "}
            {info.map && (
              <a href={info.map} target="_blank" rel="noopener noreferrer">
                Виж на картата
              </a>
            )}
          </dd>
          <dt>Албум</dt>
          <dd>
            <Link href={withType(`/f/${info.album.id}`, "photo")} onClick={onLeave}>
              {info.album.name}
            </Link>
          </dd>
          {info.camera && (
            <>
              <dt>Апарат</dt>
              <dd>{info.camera}</dd>
            </>
          )}
          {info.size && (
            <>
              <dt>Размер</dt>
              <dd>{info.size}</dd>
            </>
          )}
        </dl>
      )}
      <a href={driveViewUrl(id)} target="_blank" rel="noopener noreferrer">
        Отвори в Drive
      </a>
    </aside>
  );
}
