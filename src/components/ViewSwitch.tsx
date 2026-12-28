"use client";

import { useSyncExternalStore } from "react";
import { CHOICES, type ViewChoice, type ViewName } from "@/lib/view";
import { Icon } from "./Icon";

const CHANGED = "viewchange";

function subscribe(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
}

function useView<N extends ViewName>(name: N): [ViewChoice<N>, (choice: ViewChoice<N>) => void] {
  const usual = CHOICES[name][0] as ViewChoice<N>;
  const now = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset[name] as ViewChoice<N> | undefined) ?? usual,
    () => usual,
  );
  return [
    now,
    (choice) => {
      document.documentElement.dataset[name] = choice;
      try {
        localStorage.setItem(name, choice);
      } catch {
        // Storage is switched off: the choice lasts until the page is reloaded.
      }
      window.dispatchEvent(new Event(CHANGED));
    },
  ];
}

const SHAPES = [
  ["grid", "Мрежа"],
  ["list", "Списък"],
] as const;
const SIZES = [
  ["small", "Малки"],
  ["medium", "Средни"],
  ["large", "Големи"],
] as const;

/** Grid or list, and how large the photos are. */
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
      <div role="group" aria-label="Размер на снимките">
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
