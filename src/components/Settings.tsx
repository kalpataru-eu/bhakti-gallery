"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { chooseTheme, currentTheme, type Theme } from "@/lib/theme";
import type { ViewName } from "@/lib/view";
import { Icon } from "./Icon";
import { onViewChange, SHAPES, SIZES, useUsualView, viewChanged } from "./ViewSwitch";

const THEMES = [
  ["dark", "Тъмен", "moon"],
  ["light", "Светъл", "sun"],
] as const;

/** Dark or light. `labelled` spells it out; the menu has room for the signs only. */
export function ThemeSwitch({ labelled }: { labelled?: boolean }) {
  const now = useSyncExternalStore<Theme>(onViewChange, currentTheme, () => "dark");
  return (
    <div className={labelled ? "view labelled" : "view"}>
      <div role="group" aria-label="Фон">
        {THEMES.map(([value, label, icon]) => (
          <button
            key={value}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={now === value}
            onClick={() => {
              chooseTheme(value);
              viewChanged();
            }}
          >
            <Icon name={icon} />
            {labelled && label}
          </button>
        ))}
      </div>
    </div>
  );
}

const FOLDERS = [
  ["shown", "Отворено"],
  ["hidden", "Свито"],
] as const;

type ChoiceProps = {
  name: ViewName;
  label: string;
  options: readonly (readonly [string, string])[];
  /** The same sign as on the pages, by which it is known there. */
  sign: (value: string) => ReactNode;
};

function Choice({ name, label, options, sign }: ChoiceProps) {
  const [now, choose] = useUsualView(name);
  return (
    <div className="view labelled">
      <div role="group" aria-label={label}>
        {options.map(([value, text]) => (
          <button key={value} type="button" aria-pressed={now === value} onClick={() => choose(value as typeof now)}>
            {sign(value)}
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What each page starts with; most of it can be changed on the pages for now. Grid or list is on trial, for admins. */
export function Settings({ admin }: { admin: boolean }) {
  return (
    <ul className="settings">
      <li>
        <span>Фон</span>
        <ThemeSwitch labelled />
      </li>
      <li>
        <span>
          Размер по подразбиране
          <small>на снимките, видеата и албумите</small>
        </span>
        <Choice name="size" label="Размер" options={SIZES} sign={(value) => <span className={`square ${value}`} />} />
      </li>
      <li className="wide-only">
        <span>
          Меню с папките по подразбиране
          <small>вляво, на компютър</small>
        </span>
        <Choice name="folders" label="Меню с папките" options={FOLDERS} sign={(value) => <Icon name={value === "shown" ? "panel" : "folded"} />} />
      </li>
      {admin && (
        <li>
          <span>
            Изглед по подразбиране
            <small>само за админи; на снимките, видеата и албумите</small>
          </span>
          <Choice name="photos" label="Изглед" options={SHAPES} sign={(value) => <Icon name={value === "list" ? "list" : "grid"} />} />
        </li>
      )}
    </ul>
  );
}
