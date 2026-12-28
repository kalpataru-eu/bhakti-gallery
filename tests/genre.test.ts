import { expect, it } from "vitest";
import { genresOf } from "@/lib/drive/genre";

it.each([
  ["НП 2024.09.01 Джанмащами Крипадхам.mp4", "Неделни Програми / 2024", ["lecture", "festival"]],
  ["НП 2026.10.18 Любимите бхаджани на Гурудев.mp4", "Неделни Програми / 2026", ["lecture"]],
  ["ГК 2026.04.20 ЧЧ МЛ 1.46-87 Махапрабху и Ратха-Ятрата.m4a", "Гита Курс / 2026", ["lecture"]],
  ["11. 07.03.2022 В търсене на съвършената цел.mp4", "Гита Курс / В търсене", ["lecture"]],
  ["БССМ 2023.11.25 19РМ Мантра медитация.mp4", "BSSM 2023", ["kirtan"]],
  ["2017-05-07 pm Лекция на Гурудев, мантра медитация.mp3", "Мела", ["lecture", "kirtan"]],
  ["БССМ 2022.12.10 8АМ.mp4", "BSSM 2022", ["lecture"]],
  ["Sweet kirtan in Pécs-1.m4a", "2026 09 Janmashtami (devotees)", ["kirtan", "festival"]],
  ["BKTM 2019.01.04 Yoga studio Diwali.wav", "2019 BKTM", ["other"]],
  ["ШБ 1.1 Появяването на Бог Кришна.mp3", "Книги / Шримад Бхагаватам", ["book"]],
  ["НП 2024.01.07 Вярата Анантабхаджан.mp4", "Неделни Програми / 2024", ["lecture"]],
  ["BKTM 2024.08.11 10AM Плод на Махамантрата.m4a", "Мела", ["lecture"]],
  ["20210816_090459.mp4", "Pictures and more", ["other"]],
])("sorts %s", (name, folders, groups) => {
  expect(genresOf(name, folders)).toEqual(groups);
});
