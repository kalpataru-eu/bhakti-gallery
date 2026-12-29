import { expect, it } from "vitest";
import { createVocabulary, distance, soundOf, splitWords, stemOf } from "@/lib/drive/words";

const names = ["НП Чистата преданост", "За вярата", "Лекции в Лудащо", "2021-08 Mela Ludasto", "Krishna mahamantra", "Кришна и гопите", "ГК 2019.09.30 БГ 18.66", "Карма йога", "Картата"];
const match = createVocabulary(names);
const found = (word: string) => names.filter(match(word).matches);

it("knows a word in its other forms", () => {
  for (const [a, b] of [["преданост", "предаността"], ["вяра", "вярата"], ["лекция", "лекциите"], ["смирение", "смирението"], ["син", "синовете"], ["път", "пътят"], ["lecture", "lectures"]]) {
    expect(stemOf(a), a).toBe(stemOf(b));
  }
  expect(found("предаността")).toEqual([names[0]]);
  expect(found("вяра")).toEqual([names[1]]);
});

it("knows a word in the other alphabet and other spellings", () => {
  for (const [a, b] of [["Кришна", "Krishna"], ["Кришна", "Kṛṣṇa"], ["Тиртха", "tirtha"], ["Чайтаня", "Chaitanya"], ["джая", "jaya"], ["Лудащо", "Ludashto"], ["Лудащо", "Ludasto"], ["Гюлечица", "Gyulechitsa"], ["София", "Sofia"], ["бхакти", "bhakti"]]) {
    expect(soundOf(a), `${a} ${b}`).toBe(soundOf(b));
  }
  expect(found("krishna")).toEqual([names[4], names[5]]);
  expect(found("ludashto")).toEqual([names[2], names[3]]);
  expect(found("мантра")).toEqual([names[4]]);
});

it("does not take a short word for a longer one that only sounds alike", () => {
  expect(found("карма")).toEqual([names[7]]);
});

it("looks for a slip of the finger only when there is nothing else", () => {
  expect(match("кришан")).toMatchObject({ instead: "кришна" });
  expect(match("кришна").instead).toBeUndefined();
  expect(found("прданост")).toEqual([names[0]]);
  expect(found("хеликоптер")).toEqual([]);
  expect(match("хеликоптер").instead).toBeUndefined();
});

it("keeps dates and verses as they are typed", () => {
  expect(found("18.66")).toEqual([names[6]]);
  expect(found("2021-08")).toEqual([names[3]]);
});

it("splits what was typed and leaves out the small words", () => {
  expect(splitWords("„Гита-курс“, 18.66")).toEqual(["гита", "курс", "18.66"]);
  expect(splitWords("Лекции за преданост")).toEqual(["лекции", "преданост"]);
  expect(splitWords("за")).toEqual(["за"]);
  expect(splitWords("  „“ ")).toEqual([]);
});

it("counts letters to change", () => {
  expect(distance("krisna", "krisan", 2)).toBe(1);
  expect(distance("abc", "abcdef", 2)).toBe(3);
});
