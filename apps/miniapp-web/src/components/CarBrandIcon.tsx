const badges = [
  { names: /^(volvo|вольво)/iu, path: "M17 7l4-4m-4 0h4v4M19 13a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" },
  { names: /^fiat/iu, path: "M4 19V5h7M4 11h6m5-6v14m4-14h2v14" },
  { names: /^citro[eë]n/iu, path: "m4 12 8-6 8 6M4 18l8-6 8 6" },
  { names: /^opel/iu, path: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM2 12h9l-2 3 6-4h7" },
  { names: /^mer[cs]edes/iu, path: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 4v8l7 4m-7-4-7 4" },
  { names: /^(audi|ауді)/iu, path: "M8 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm5 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm5 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm5 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" },
];

export function CarBrandIcon({ name }: { name: string }) {
  const path = badges.find(({ names }) => names.test(name.trim()))?.path ?? "M5 12h14";
  return (
    <svg className="road-icon" width="22" height="22" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
