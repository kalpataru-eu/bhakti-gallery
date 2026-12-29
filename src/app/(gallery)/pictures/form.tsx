"use client";

import { useEffect, useRef, useState } from "react";
import { FolderArt } from "@/components/FolderArt";
import { COLORS, lookOf, type Changed } from "@/lib/folder-looks";
import { saveColor, savePhoto } from "./actions";
import { Crop } from "./crop";

// The colour picker reports every move of the hand.
const REST_MS = 600;
const FAILED = "Не е записано. Опитай пак.";

/** One main folder: its picture, the colours to choose from and, for a person, the photo. */
export function FolderLook({ folder, name, saved }: { folder: string; name: string; saved?: Changed }) {
  const { color: first, portrait } = lookOf(folder);
  const [color, setColor] = useState(saved?.color ?? first);
  const [said, setSaid] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const kept = useRef(color);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function pick(next: string, wait = 0) {
    setColor(next);
    setSaid("Записвам…");
    clearTimeout(timer.current);
    const turn = ++latest.current;
    timer.current = setTimeout(async () => {
      const done = await saveColor(folder, next === first ? null : next).catch(() => false);
      if (done) kept.current = next;
      if (turn !== latest.current) return;
      if (!done) setColor(kept.current);
      setSaid(done ? "Записано." : FAILED);
    }, wait);
  }

  async function send(photo: Blob | null) {
    setBusy(true);
    setSaid("Записвам…");
    const form = new FormData();
    form.set("folder", folder);
    if (photo) form.set("photo", photo);
    const done = await savePhoto(form).catch(() => false);
    setBusy(false);
    if (done) setFile(null);
    setSaid(done ? "Записано." : FAILED);
  }

  return (
    <>
      <FolderArt folder={folder} changed={{ color, photo: saved?.photo }} />
      <div>
        <h2>{name}</h2>
        <div className="swatches" role="group" aria-label={`Фон на ${name}`}>
          {COLORS.map((one) => (
            <button
              key={one}
              type="button"
              aria-label={one}
              aria-pressed={one === color}
              style={{ background: one }}
              onClick={() => pick(one)}
            />
          ))}
          <label>
            <input type="color" value={color} onChange={(event) => pick(event.target.value, REST_MS)} />
            Друг цвят
          </label>
          {color !== first && (
            <button type="button" className="first" onClick={() => pick(first)}>
              Върни първия
            </button>
          )}
        </div>
        {portrait && (
          <div className="change-photo">
            {file ? (
              <Crop
                key={`${file.name} ${file.lastModified}`}
                file={file}
                busy={busy}
                onDone={send}
                onLeave={(why) => {
                  setFile(null);
                  setSaid(why ?? "");
                }}
              />
            ) : (
              <>
                <label>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      setSaid("");
                      setFile(event.target.files?.[0] ?? null);
                    }}
                  />
                  Смени снимката
                </label>
                {saved?.photo && (
                  <button type="button" className="first" disabled={busy} onClick={() => send(null)}>
                    Върни първата снимка
                  </button>
                )}
              </>
            )}
          </div>
        )}
        <p role={said.startsWith("Не") ? "alert" : "status"}>{said}</p>
      </div>
    </>
  );
}
