import { expect, it } from "vitest";
import { buildCatalog, type NamedFile } from "@/lib/drive/catalog";
import { soundOf } from "@/lib/drive/sound";

const FOLDER = "application/vnd.google-apps.folder";
const file = (id: string, parent: string, mimeType: string, name: string): NamedFile => ({ id, name, mimeType, parents: [parent] });
const catalog = buildCatalog(
  [
    file("root", "top", FOLDER, "Public"),
    file("v", "root", FOLDER, "Видео"),
    file("a", "root", FOLDER, "Аудио"),
    file("dated", "v", "video/mp4", "БКТ 2024.05.02 08АМ Беседа.mp4"),
    file("dated-sound", "a", "audio/mpeg", "БКТ 2024.05.02 08AM Беседа audio.mp3"),
    file("beside", "v", "video/mp4", "M1 BG video.mp4"),
    file("beside-sound", "v", "audio/mp4", "M1 BG audio.m4a"),
    file("part", "v", "video/mp4", "part 1.mp4"),
    file("part-sound", "a", "audio/mpeg", "part 1.mp3"),
    file("twice", "v", "video/mp4", "НП 2024.01.01 Среща.mp4"),
    file("twice-1", "a", "audio/mpeg", "НП 2024.01.01 Среща.mp3"),
    file("twice-2", "root", "audio/mpeg", "НП 2024.01.01 Среща.mp3"),
    file("nameless", "v", "video/mp4", "video.mp4"),
    file("nameless-sound", "v", "audio/mpeg", "audio.mp3"),
  ],
  "root",
  1,
);
const sound = (id: string) => soundOf(id, catalog.files.find((one) => one.id === id)!.name, catalog)?.id;

it("finds the recording of the same talk", () => {
  expect(sound("dated")).toBe("dated-sound");
  expect(sound("beside")).toBe("beside-sound");
});

it("finds none where it would be a guess", () => {
  expect(sound("part")).toBeUndefined();
  expect(sound("twice")).toBeUndefined();
  expect(sound("nameless")).toBeUndefined();
  expect(soundOf("dated", "x", null)).toBeUndefined();
});
