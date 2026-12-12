// "roadTimesheetRetro" has no tile of its own on purpose -- it's reached from
// the road timesheet's own hub screen (it's a mode of that same journal, not a
// separate part of the app), but it lives as its own top-level screen so only
// one of the two is ever mounted, keeping a single owner of Telegram's back
// button at any time.
export type Screen =
  | "menu"
  | "calendar"
  | "objectsMap"
  | "cars"
  | "logistics"
  | "roadTimesheet"
  | "roadTimesheetRetro"
  | "materials"
  | "stats"
  | "tools"
  | "approval"
  | "adminOverview"
  | "actionLog";

type Accent = "blue" | "green" | "orange" | "purple" | "teal" | "gray";

const ITEMS: { screen: Screen; icon: string; title: string; ready: boolean; accent: Accent }[] = [
  { screen: "logistics", icon: "🚚", title: "Логістика", ready: true, accent: "blue" },
  { screen: "roadTimesheet", icon: "🚗", title: "Дорожній табель", ready: true, accent: "green" },
  { screen: "materials", icon: "🧱", title: "Матеріали", ready: true, accent: "orange" },
  { screen: "cars", icon: "🚙", title: "Автомобілі", ready: true, accent: "teal" },
  { screen: "stats", icon: "📊", title: "Статистика", ready: true, accent: "purple" },
  { screen: "tools", icon: "🧰", title: "Інструменти", ready: false, accent: "teal" },
  { screen: "approval", icon: "✅", title: "Затвердження", ready: false, accent: "gray" },
  { screen: "adminOverview", icon: "🚚", title: "Поточні поїздки", ready: true, accent: "blue" },
  // Тимчасово, на час обкатки: журнал натискань, щоб розбирати проблеми
  // за фактами, а не за переказом.
  { screen: "actionLog", icon: "🧾", title: "Журнал дій", ready: true, accent: "gray" },
];

const MENU_ICON_PATHS: Partial<Record<Screen, string>> = {
  cars: "M5 17h14v-6l-2-5H7l-2 5v6Zm0-6h14M7 17v2m10-2v2M7 14h2m6 0h2",
  logistics: "M3 16V5h12v11M15 8h4l2 3v5h-2M3 16h2m4 0h6m4 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm-10 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
  roadTimesheet: "M8 5H5v16h14V5h-3M8 3h8v4H8zM8 12h8m-8 4h8",
  materials: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  stats: "M4 20v-5h4v5H4Zm6 0V10h4v10h-4Zm6 0V4h4v16h-4Z",
  tools: "M14 6a5 5 0 0 0-6 6l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3 3-3Z",
  approval: "m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Zm-3 9 2 2 4-4",
  adminOverview: "M3 16V5h12v11M15 8h4l2 3v5h-2M3 16h2m4 0h6m4 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm-10 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
  actionLog: "M6 3h9l3 3v15H6V3Zm8 0v5h4m-9 4h6m-6 4h6",
};

// A bit of warmth on the one screen every user sees every single time --
// doesn't need real data, just the time of day already known client-side.
function greeting(): { emoji: string; text: string } {
  const hour = new Date().getHours();
  if (hour < 6) return { emoji: "🌙", text: "Доброї ночі" };
  if (hour < 12) return { emoji: "🌅", text: "Доброго ранку" };
  if (hour < 18) return { emoji: "☀️", text: "Доброго дня" };
  return { emoji: "🌆", text: "Доброго вечора" };
}

export function Menu({
  userName,
  isAdmin,
  onNavigate,
}: {
  userName?: string;
  isAdmin?: boolean;
  onNavigate: (s: Screen) => void;
}) {
  const { emoji, text } = greeting();
  // "Затвердження" is admin-only real functionality -- hidden for brigadiers
  // entirely (a "Скоро" tile that never turns real for them would just be
  // noise), shown as ready for admins instead of the static placeholder.
  // Both admin-only: approving days and watching them happen are the two
  // things only an admin does.
  // Журнал дій теж адмінський: бригадиру він нічого не дає, а список чужих
  // натискань йому бачити нічого.
  const items = ITEMS.filter(
    (item) => !["logistics", "tools"].includes(item.screen) && (!["cars", "approval", "adminOverview", "actionLog"].includes(item.screen) || isAdmin),
  ).map((item) =>
    item.screen === "approval" ? { ...item, ready: true } : item,
  );
  return (
    <div>
      <div className="menu-header">
        <span className="menu-brand">Ландшафтний острів</span>
        <div className="menu-greeting-emoji">{emoji}</div>
        <h1>
          {text}
          {userName ? `, ${userName}` : ""}
        </h1>
        <div className="hint menu-instruction">Оберіть розділ</div>
      </div>

      <div className="menu-grid">
        {items.map((item) => (
          <button key={item.screen} data-section={item.screen} className="menu-card" onClick={() => onNavigate(item.screen)}>
            {!item.ready && <span className="badge menu-card-badge">Скоро</span>}
            <span className={`menu-card-icon accent-${item.accent}`}>{item.icon}</span>
            <svg className="menu-outline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={MENU_ICON_PATHS[item.screen]} />
            </svg>
            <span className="menu-card-title">{item.title}</span>
            {item.ready && <span className="menu-chevron" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
