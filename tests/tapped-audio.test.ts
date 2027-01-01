import { afterEach, expect, it, vi } from "vitest";
import { createDeck } from "@/lib/player";
import { recordingOf, takeTap, tapAudio } from "@/lib/tapped-audio";

afterEach(() => void vi.useRealTimers());

const fake = (readyState = 0) => {
  const did: string[] = [];
  let src = "";
  return {
    did,
    currentTime: 0,
    paused: true,
    error: null,
    readyState,
    get src() {
      return src;
    },
    set src(to: string) {
      src = to;
      did.push(`src ${to}`);
    },
    load: () => void did.push("load"),
    play: async () => void did.push("play"),
    pause: () => void did.push("pause"),
  };
};

it("knows a link to a recording from the others", () => {
  expect(recordingOf("https://site/a/abc?f=x")).toBe("abc");
  for (const other of ["/v/abc", "/f/abc", "/all?type=audio", "/a/", "/a/abc/more"]) expect(recordingOf(other)).toBeNull();
});

it("starts and silences the sound inside the tap, and remembers it for a while", () => {
  vi.useFakeTimers();
  const audio = fake();
  tapAudio("abc", audio as unknown as HTMLAudioElement);
  expect(audio.did).toEqual(["src /api/audio/abc", "play", "pause"]);
  // Another recording's page does not use it up.
  expect(takeTap("other")).toBe(false);
  expect(takeTap("abc")).toBe(true);
  expect(takeTap("abc")).toBe(false);
  tapAudio("abc", fake() as unknown as HTMLAudioElement);
  vi.advanceTimersByTime(61_000);
  expect(takeTap("abc")).toBe(false);
});

it("goes on with the recording that is already there", () => {
  const audio = fake();
  tapAudio("abc", audio as unknown as HTMLAudioElement);
  tapAudio("abc", audio as unknown as HTMLAudioElement);
  expect(audio.did.slice(3)).toEqual(["play"]);
  const going = fake(1);
  going.currentTime = 200;
  createDeck(going, ["abc"], (id) => id, () => {}, () => 90).load(0, true, "going");
  expect(going.currentTime).toBe(200);
});

it("plays what the tap has asked for without asking again, from where it was left", () => {
  const early = fake(1);
  createDeck(early, ["abc"], (id) => id, () => {}, () => 90).load(0, true, "loading");
  expect(early.did).toEqual(["play"]);
  expect(early.currentTime).toBe(90);

  const late = fake(0);
  const deck = createDeck(late, ["abc"], (id) => id, () => {}, () => 90);
  deck.load(0, true, "loading");
  expect(late.currentTime).toBe(0);
  deck.loaded();
  expect(late.currentTime).toBe(90);
});
