const paths = {
  car: "M4 17v2m16-2v2M4 10l2-5h12l2 5M4 10h16l1 2v5H3v-5l1-2Zm2 4h2m8 0h2",
  works: "M3 5h18v14H3zM3 10h18M3 14h18M9 5v5m6 0v4m-6 0v5",
  repeat: "M20 4v5h-5M4 20v-5h5M20 9a8 8 0 0 0-14-3m-2 9a8 8 0 0 0 14 3",
  clipboard: "M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12h8m-8 4h8",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2H4Z",
  pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
  up: "m6 15 6-6 6 6",
  down: "m6 9 6 6 6-6",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  edit: "m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4",
  play: "m6 4 14 8-14 8V4Z",
  plus: "M12 5v14M5 12h14",
  home: "m3 10 9-7 9 7v11h-6v-7H9v7H3V10Z",
};

export function RoadIcon({ name, legacy }: { name: keyof typeof paths; legacy: string }) {
  return <>
    <span className="road-classic-label" aria-hidden="true">{legacy}</span>
    <svg className="road-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  </>;
}
