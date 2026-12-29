const PATHS = {
  folder: "M3 6h6l2 2h10v11H3z",
  photo: "M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 4M16 9h.01",
  video: "M3 5h18v14H3zM10 9l5 3-5 3z",
  audio: "M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
  prev: "M18 6l-9 6 9 6zM6 6v12",
  next: "M6 6l9 6-9 6zM18 6v12",
  volume: "M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6",
  book: "M12 6c-2.5-1.5-5.5-2-9-2v14c3.5 0 6.5.5 9 2 2.5-1.5 5.5-2 9-2V4c-3.5 0-6.5.5-9 2zM12 6v14",
  exit: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  close: "M6 6l12 12M18 6L6 18",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5",
  people: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c0-3.5 2.5-5.5 6.5-5.5s6.5 2 6.5 5.5M16 5.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2.2.7 3.5 2.4 3.5 5.2",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21",
  open: "M9 6l6 6-6 6",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  list: "M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10",
  mine: "M6 3h12v18l-6-5-6 5z",
  plus: "M12 5v14M5 12h14",
  chart: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
  heart: "M12 20S3.5 14.8 3.5 8.9A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.5C20.5 14.8 12 20 12 20z",
  bin: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  contrast: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  palette: "M12 3a9 9 0 1 0 0 18c1.500 0 2-1 2-2 0-1.300.7-2 2-2h2a3 3 0 0 0 3-3c0-6-4-11-9-11zM7.500 12h.01M10 8h.01M15 8.500h.01",
  folded: "M3 5h18v14H3zM6 5v14",
  panel: "M3 5h18v14H3zM9 5v14",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
