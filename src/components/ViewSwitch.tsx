"use client";

import { useSyncExternalStore } from "react";
import { changeView, CHOICES, setUsualView, usualView, type ViewChoice, type ViewName } from "@/lib/view";
import { Icon } from "./Icon";

const CHANGED = "viewchange";

export function onViewChange(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
}

/** Tells every switch on the page, so that all show the same. */
export const viewChanged = () => window.dispatchEvent(new Event(CHANGED));

/** What is shown now, and a change of it. */
function useView<N extends ViewName>(name: N): [ViewChoice<N>, (choice: ViewChoice<N>) => void] {
  const usual = CHOICES[name][0] as ViewChoice<N>;
  const now = useSyncExternalStore(
    onViewChange,
    () => (document.documentElement.dataset[name] as ViewChoice<N> | undefined) ?? usual,
    () => usual,
  );
  return [
    now,
    (choice) => {
      // The folders have one button only, so it is remembered.
      (name === "folders" ? setUsualView : changeView)(name, choice);
      viewChanged();
    },
  ];
}

/** What the settings say, whatever is shown now. */
export function useUsualView<N extends ViewName>(name: N): [ViewChoice<N>, (choice: ViewChoice<N>) => void] {
  const usual = useSyncExternalStore(onViewChange, () => usualView(name), () => CHOICES[name][0] as ViewChoice<N>);
  return [
    usual,
    (choice) => {
      setUsualView(name, choice);
      viewChanged();
    },
  ];
}

export const SHAPES = [
  ["grid", "Мрежа"],
  ["list", "Списък"],
] as const;
export const SIZES = [
  ["small", "Малки"],
  ["medium", "Средни"],
  ["large", "Големи"],
] as const;

/** Grid or list, and how large the photos and videos are. */
export function ViewSwitch() {
  const [shape, setShape] = useView("photos");
  const [size, setSize] = useView("size");
  return (
    <div className="view">
      <div role="group" aria-label="Изглед">
        {SHAPES.map(([value, label]) => (
          <button key={value} type="button" title={label} aria-label={label} aria-pressed={shape === value} onClick={() => setShape(value)}>
            <Icon name={value} />
          </button>
        ))}
      </div>
      <div role="group" aria-label="Размер">
        {SIZES.map(([value, label]) => (
          <button key={value} type="button" title={label} aria-label={label} aria-pressed={size === value} onClick={() => setSize(value)}>
            <span className={`square ${value}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Folds the list on the left away, to give its room to the page. A phone has its own button. */
export function SideHide({ label }: { label: string }) {
  const [folders, setFolders] = useView("folders");
  const shown = folders === "shown";
  const text = shown ? `Скрий ${label}` : `Покажи ${label}`;
  return (
    <button
      type="button"
      className="side-hide"
      title={text}
      aria-label={text}
      aria-expanded={shown}
      onClick={() => setFolders(shown ? "hidden" : "shown")}
    >
      <Icon name="panel" />
      {shown && <span>{text}</span>}
    </button>
  );
}
