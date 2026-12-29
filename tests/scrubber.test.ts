import { expect, it } from "vitest";
import { markAt, placeMarks } from "@/components/Scrubber";
import { ratioOf } from "@/lib/drive/catalog";

const marks = [
  { at: 0, label: "май 2021", year: "2021" },
  { at: 0.5, label: "март 2021", year: "2021" },
  { at: 0.51, label: "юни 2020", year: "2020" },
  { at: 0.52, label: "май 2019", year: "2019" },
  { at: 1, label: "май 2018", year: "2018" },
];

it("names the month one is in", () => {
  expect(markAt(marks, 0.3)?.label).toBe("май 2021");
  expect(markAt(marks, 0.515)?.label).toBe("юни 2020");
  expect(markAt(marks, 1)?.label).toBe("май 2018");
  expect(markAt([], 1)).toBeUndefined();
});

it("writes the years that fit and leaves none over another", () => {
  expect(placeMarks(marks, 500).filter(({ year }) => year).map(({ year }) => year)).toEqual(["2021", "2020", "2018"]);
  expect(placeMarks(marks, 5000).map(({ year }) => year ?? "·")).toEqual(["2021", "·", "2020", "2019", "2018"]);
});

it("knows how wide a photo is as it is seen", () => {
  expect(ratioOf({ width: 4000, height: 3000 })).toBe(1.33);
  expect(ratioOf({ width: 4000, height: 3000, rotation: 1 })).toBe(0.75);
  expect(ratioOf({ time: "x" })).toBeUndefined();
  expect(ratioOf(null)).toBeUndefined();
});
