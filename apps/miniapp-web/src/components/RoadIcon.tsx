import { type ReactNode } from "react";

const paths = {
  money: "M3 6h18v12H3zM7 6v3H3m14-3v3h4M7 18v-3H3m14 3v-3h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  check: "m5 12 4 4L19 6",
  chart: "M4 20V10h4v10M10 20V4h4v16M16 20v-6h4v6",
  stop: "M5 5h14v14H5z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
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
  pause: "M9 4v16m6-16v16",
  skip: "m5 4 13 8-13 8V4Zm14 0v16",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  unlock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 7-2",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-4M17 3a4 4 0 0 1 0 8",
  warning: "M12 3 2 21h20L12 3Zm0 6v4m0 4h.01",
  circle: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  tool: "M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-4 4-4-4 4-4Z",
  box: "M3 7l9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10",
  walk: "M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 21l3-6 4 6M6 13l4-4 4 4h4M10 9l2 6",
  save: "M4 3h13l4 4v14H3V3h1Zm3 0v6h10V3M7 21v-8h10v8",
  camera: "M3 7h5l2-3h4l2 3h5v14H3V7Zm9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  flag: "M5 21V3m0 1h14l-3 4 3 4H5",
  send: "m3 3 18 9-18 9 4-9-4-9Zm4 9h14",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  building: "M3 21h18M5 21V3h14v18M9 7h1m4 0h1m-6 5h1m4 0h1m-4 9v-5h2v5",
  key: "M14 3a6 6 0 1 1-4 10l-7 7v-5l3-3h3a6 6 0 0 1 5-9Z",
  ruler: "m3 16 13-13 5 5-13 13-5-5Zm8-8 2 2m2-6 2 2m-10 8 2 2",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  minus: "M5 12h14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  question: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-3 6a3 3 0 1 1 4 3c-1 1-1 2-1 3m0 2h.01",
  phone: "M7 3h10v18H7zM11 18h2",
  archive: "M3 4h18v5H3zM5 9v12h14V9m-9 4h4",
  number: "M9 3 5 21M19 3l-4 18M3 9h18M3 15h18",
  home: "m3 10 9-7 9 7v11h-6v-7H9v7H3V10Z",
};

export function RoadIcon({ name, legacy }: { name: keyof typeof paths; legacy: string }) {
  return <>
    <span className="road-classic-label" aria-hidden="true">{legacy}</span>
    <svg className="road-icon" data-icon-tone={legacy === "🔴" ? "danger" : legacy === "🟡" || legacy === "⚠️" ? "warning" : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  </>;
}


// Preserve classic text exactly; the new theme substitutes only known UI pictographs.
const iconAliases: Record<string, keyof typeof paths> = {
  "📍":"pin", "⚠":"warning", "👥":"users", "✅":"check", "🚗":"car", "✏":"edit",
  "🛠":"tool", "🗑":"trash", "🔒":"lock", "🚶":"walk", "🚐":"car", "👤":"person",
  "🚙":"car", "💾":"save", "🧱":"box", "🕒":"clock", "➕":"plus", "🚚":"car",
  "📷":"camera", "🏁":"flag", "🟡":"circle", "🏠":"home", "📋":"clipboard",
  "🔴":"circle", "📅":"calendar", "📤":"send", "💸":"money", "🚧":"warning",
  "🗓":"calendar", "🏗":"building", "📊":"chart", "🕓":"clock", "📏":"ruler",
  "🧰":"tool", "🔢":"number", "➡":"arrow", "🧾":"clipboard", "💰":"money",
  "🔓":"unlock", "🔄":"repeat", "🔁":"repeat", "❓":"question", "📄":"clipboard",
  "🗄":"archive", "➖":"minus", "👆":"arrow", "📱":"phone", "⛔":"stop",
  "🎉":"check", "🏢":"building", "🔑":"key", "📥":"download", "📦":"box",
  "🔧":"tool", "✍":"edit", "🔀":"repeat", "🚏":"pin", "🔼":"up", "🔽":"down",
  "🛑":"stop", "↩":"repeat", "ℹ":"question", "▶":"play", "⏭":"skip", "⏱":"clock", "⏹":"stop", "⏸":"pause", "⏳":"clock", "👀":"eye", "👁":"eye", "🧑‍🔧":"person",
};
const iconPattern = /\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
export function iconText(value: ReactNode): ReactNode {
  if (typeof value !== "string") return value;
  const matches = [...value.matchAll(iconPattern)];
  if (!matches.length) return value;
  const parts: ReactNode[] = [];
  let index = 0;
  for (const match of matches) {
    const at = match.index;
    const name = iconAliases[match[0].replace(/\uFE0F/g, "")];
    if (!name) continue;
    parts.push(value.slice(index, at), <RoadIcon key={at} name={name} legacy={match[0]} />);
    index = at + match[0].length;
  }
  parts.push(value.slice(index));
  return parts;
}
