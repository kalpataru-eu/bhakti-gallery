import { expect, test } from "vitest";
import { dayIn, labelOf } from "@/lib/drive/label";

test.each([
  ['ГК 2026.01.19 ЧЧ АЛ глава 16.1-26 "Лила".mp4', 'ЧЧ АЛ глава 16.1-26 "Лила"', "gita", "19.01.2026"],
  ["НП 2026.12.13 Споделяне.mp4", "Споделяне", "sunday", "13.12.2026"],
  ["НП 2026.12.13.mp4", "Неделна програма", "sunday", "13.12.2026"],
  ["ГК 2015 БГ 1 глава Въведение.3gp", "2015 БГ 1 глава Въведение", "gita", undefined],
  ["БССМ 2026.09.18 18 PM.mp4", "БССМ, 18 ч.", undefined, "18.09.2026"],
  ["BKT 2025.08.12 AM10.mp4", "BKT, 10 ч.", undefined, "12.08.2025"],
  ["BKT 2026.04.30 7PM.mp4", "BKT, 19 ч.", undefined, "30.04.2026"],
  ["BKTM 2026.01.01 11AM Motto Bulgarian.mp4", "BKTM 11AM Motto Bulgarian", undefined, "01.01.2026"],
  ["01. 14.08.2023 Opening of the mela.mp4", "01. Opening of the mela", undefined, "14.08.2023"],
  ["02. Gurudev 04.01.2024 morning.mp4", "02. Gurudev morning", undefined, "04.01.2024"],
  ["2026 09 04 Janmashtami Abhishek.MOV", "Janmashtami Abhishek", undefined, "04.09.2026"],
  ["2018-08-12 Чайтаня Чаритамрита 1.MTS", "Чайтаня Чаритамрита 1", undefined, "12.08.2018"],
  // Not a date, not a name, or not at the start: all stays.
  ["ШБ 1.10.13 Бог Кришна.mp4", "ШБ 1.10.13 Бог Кришна", undefined, undefined],
  ["2026.13.45 Лекция.mp4", "2026.13.45 Лекция", undefined, undefined],
  ["2026.09.18.mp4", "2026.09.18", undefined, "18.09.2026"],
  ["20210814_152351.mp4", "20210814_152351", undefined, undefined],
  ["Лекция за деня 04.01.2024 в София.mp4", "Лекция за деня 04.01.2024 в София", undefined, "04.01.2024"],
  ["НПО среща.mp4", "НПО среща", undefined, undefined],
])("%s", (name, title, series, date) => {
  expect(labelOf(name)).toEqual({ title, series, date });
});

test("finds the day in a name", () => {
  expect(dayIn("BKTM 2026.04.16 19PM Dealing with illusion part 1.mp4")).toBe("2026-04-16");
  expect(dayIn("04. 31.01.2021 Sripad B.V. Sadhu Maharadj.mp4")).toBe("2021-01-31");
  expect(dayIn("20241025 Хармония.MOV")).toBe("2024-10-25");
  expect(dayIn("Част 1 видео.mp4")).toBeUndefined();
  expect(dayIn("20249925 x.mp4")).toBeUndefined();
});
