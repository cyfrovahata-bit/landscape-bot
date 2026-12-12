import { WeatherPanel } from "../features/weather/WeatherPanel";
import { TripMapPreview } from "../features/trip-map/TripMap";
import { CompactSelect } from "../components/CompactSelect";
import { useEffect, useRef, useState } from "react";
import { api, type TripPlan } from "../lib/api";
import { todayISO } from "../lib/date";
import { confirmDialog, haptic, useTelegramBackButton } from "../lib/telegram";

const views = [["day", "День"], ["week", "Тиждень"], ["month", "Місяць"]] as const;
type View = (typeof views)[number][0];
type CompletedTrip = {
  id: string; date: string; foremanTgId: number; foremanName: string;
  carName: string; employeeNames: string[]; km: number;
  status: "approved" | "returned" | "pending";
  objects: Array<{ objectId: string; objectName: string; works: Array<{ workId: string; workName: string; volume?: number | string; unit?: string }> }>;
};
const statuses = {
  approved: { text: "Затверджено", style: "ok" },
  pending: { text: "На підтвердженні", style: "warn" },
  returned: { text: "Повернуто", style: "warn" },
};
const shortDate = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("uk-UA", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];

function dateAt(key: string) {
  return new Date(`${key}T00:00:00Z`);
}

function shiftDay(key: string, days: number) {
  const date = dateAt(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monday(key: string) {
  return shiftDay(key, -((dateAt(key).getUTCDay() + 6) % 7));
}

function shiftMonth(key: string, amount: number) {
  const date = dateAt(key.slice(0, 7) + "-01");
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 10);
}

export function TripCalendar({ initialDate, onBack, isAdmin, onPlan }: {
  initialDate: string | null;
  onBack: () => void;
  isAdmin: boolean;
  onPlan: (date: string, plan?: TripPlan) => void;
}) {
  useTelegramBackButton(onBack);
  const today = todayISO();
  const [selected, setSelected] = useState(initialDate ?? today);
  const [view, setView] = useState<View>("month");
  const [completed, setCompleted] = useState<CompletedTrip[] | null>(null);
  const [completedError, setCompletedError] = useState("");
  const [plans, setPlans] = useState<TripPlan[] | null>(null);
  const [foreman, setForeman] = useState("");
  const [error, setError] = useState("");
  const deleting = useRef(false);
  const [actionError, setActionError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api.get<{ plans: TripPlan[] }>("/api/trip-plans")
      .then(({ plans }) => { if (active) setPlans(plans); })
      .catch((error: Error) => { if (active) setError(error.message || "Не вдалося завантажити виїзди."); });
    return () => { active = false; };
  }, [attempt]);

  const foremen = new Map<number, string>([
    ...(plans ?? []).map(plan => [plan.foremanTgId, plan.foremanName] as const),
    ...(completed ?? []).map(trip => [trip.foremanTgId, trip.foremanName] as const),
  ]);
  const visible = (plans ?? []).filter((plan) => !foreman || String(plan.foremanTgId) === foreman);
  const byDate = new Map<string, TripPlan[]>();
  const undated: TripPlan[] = [];
  for (const plan of visible) {
    if (!plan.plannedDate) {
      undated.push(plan);
      continue;
    }
    const dayPlans = byDate.get(plan.plannedDate) ?? [];
    dayPlans.push(plan);
    byDate.set(plan.plannedDate, dayPlans);
  }
  const dayPlans = (byDate.get(selected) ?? []).sort((a, b) =>
    (a.plannedTime ?? "24:00").localeCompare(b.plannedTime ?? "24:00"));
  const visibleCompleted = (completed ?? []).filter(trip => !foreman || String(trip.foremanTgId) === foreman);
  const completedByDate = new Map<string, CompletedTrip[]>();
  for (const trip of visibleCompleted) {
    const group = completedByDate.get(trip.date) ?? [];
    group.push(trip);
    completedByDate.set(trip.date, group);
  }
  const dayCompleted = completedByDate.get(selected) ?? [];
  const week = monday(selected);
  const monthStart = selected.slice(0, 7) + "-01";
  const monthGridStart = monday(monthStart);
  const monthEnd = shiftDay(shiftMonth(selected, 1), -1);
  const monthGridEnd = shiftDay(monday(monthEnd), 6);
  const gridLength = view === "week" ? 7 : (dateAt(monthGridEnd).getTime() - dateAt(monthGridStart).getTime()) / 86400000 + 1;
  const label = view === "day" ? shortDate.format(dateAt(selected))
    : view === "week" ? `${shortDate.format(dateAt(week))} – ${shortDate.format(dateAt(shiftDay(week, 6)))}`
    : monthLabel.format(dateAt(selected));

  const rangeFrom = view === "day" ? selected : view === "week" ? week : monthGridStart;
  const rangeTo = view === "day" ? selected : view === "week" ? shiftDay(week, 6) : monthGridEnd;
  useEffect(() => {
    let active = true;
    setCompleted(null);
    setCompletedError("");
    api.get<{ trips: CompletedTrip[] }>(`/api/road-timesheet/calendar?from=${rangeFrom}&to=${rangeTo}`)
      .then(({ trips }) => { if (active) setCompleted(trips); })
      .catch((error: Error) => { if (active) setCompletedError(error.message || "Не вдалося завантажити виконані виїзди."); });
    return () => { active = false; };
  }, [rangeFrom, rangeTo, attempt]);

  function move(amount: number) {
    setSelected(view === "month" ? shiftMonth(selected, amount) : shiftDay(selected, amount * (view === "week" ? 7 : 1)));
  }

  async function deletePlan(plan: TripPlan) {
    if (deleting.current) return;
    deleting.current = true;
    setActionError("");
    try {
      const name = plan.objects.map((object) => object.objectName).join(", ") || plan.carName || plan.foremanName;
      if (!(await confirmDialog(`Видалити запланований виїзд?\n\n${name}`))) return;
      await api.del(`/api/trip-plans/${plan.id}`);
      setPlans((current) => current?.filter((entry) => entry.id !== plan.id) ?? null);
      haptic("success");
    } catch (error) {
      setActionError((error as Error).message || "Не вдалося видалити виїзд.");
    } finally {
      deleting.current = false;
    }
  }

  function renderPlan(plan: TripPlan) {
    return (
      <div key={plan.id} className="calendar-weather-plan">
      <details className="calendar-trip design-surface">
        <summary>
          <span><strong>{plan.objects.map((object) => object.objectName).join(", ") || plan.carName || "Виїзд"}</strong>
            <span className="hint">{plan.foremanName}</span></span>
          <span className="calendar-trip-meta"><span className="badge badge-sm">Заплановано</span>{plan.plannedTime && <time>{plan.plannedTime}</time>}</span>
        </summary>
        <div className="calendar-trip-detail">
          {plan.carName && <div>Авто · {plan.carName}</div>}
          {plan.employeeNames.length > 0 && <div>Люди · {plan.employeeNames.join(", ")}</div>}
          {plan.objects.map((object) => (
            <div key={object.objectId}>
              <strong>{object.objectName}</strong>
              {object.works.length > 0 && <ul>{object.works.map((work) => <li key={work.workId}>{work.workName}</li>)}</ul>}
            </div>
          ))}
          <TripMapPreview objects={plan.objects} />
          {plan.note && <p>{plan.note}</p>}
          {(isAdmin || (plan.mine && !plan.assignedByAdmin)) && (
            <div className="calendar-trip-actions">
              <button type="button" className="chip design-action" onClick={() => onPlan(selected, plan)}>Змінити</button>
              <button type="button" className="chip design-action calendar-delete" onClick={() => void deletePlan(plan)}>Видалити</button>
            </div>
          )}
        </div>
      </details>
      {plan.plannedDate && plan.plannedDate >= todayISO() && plan.objects.map(object => <WeatherPanel key={object.objectId} objectId={object.objectId} objectName={object.objectName} date={plan.plannedDate!} time={plan.plannedTime} preview />)}
      </div>
    );
  }

  function renderCompleted(trip: CompletedTrip) {
    const status = statuses[trip.status];
    return <details key={trip.id} className="calendar-trip design-surface">
      <summary>
        <span><strong>{trip.objects.map(object => object.objectName).join(", ") || trip.carName || "Виїзд"}</strong>
          <span className="hint">{trip.foremanName}</span></span>
        <span className="calendar-trip-meta"><span className={`badge badge-sm ${status.style}`}>{status.text}</span><span className="hint">{trip.km} км</span></span>
      </summary>
      <div className="calendar-trip-detail">
        {trip.carName && <div>Авто · {trip.carName}</div>}
        {!!trip.employeeNames.length && <div>Люди · {trip.employeeNames.join(", ")}</div>}
        {trip.objects.map(object => <div key={object.objectId}>
          <strong>{object.objectName}</strong>
          {!!object.works.length && <ul>{object.works.map(work => <li key={work.workId}>{work.workName}{work.volume != null && work.volume !== "" ? ` · ${work.volume}${work.unit ? " " + work.unit : ""}` : ""}</li>)}</ul>}
        </div>)}
      </div>
    </details>;
  }

  return (
    <section className="trip-calendar design-controls">
      <header className="calendar-heading"><h1>Календар виїздів</h1><button className="chip design-action" onClick={onBack}>До меню</button></header>
      <div className="calendar-views" role="group" aria-label="Перегляд календаря">
        {views.map(([key, name]) => <button key={key} className={`chip design-action ${key === view ? "selected" : ""}`} aria-pressed={key === view} onClick={() => setView(key)}>{name}</button>)}
      </div>
      <div className="calendar-period">
        <button className="chip design-action" aria-label="Попередній період" onClick={() => move(-1)}>‹</button>
        <strong>{label}</strong>
        <button className="chip design-action" aria-label="Наступний період" onClick={() => move(1)}>›</button>
        <button className="chip design-action" onClick={() => setSelected(today)}>Сьогодні</button>
      </div>
      {isAdmin && foremen.size > 0 && (
        <div className="field calendar-filter">
          <label htmlFor="calendar-foreman">Бригада</label>
          <CompactSelect id="calendar-foreman" title="Бригада" value={foreman} onChange={setForeman}
            options={[
              { value: "", label: "Усі бригади" },
              ...[...foremen].sort((a, b) => a[1].localeCompare(b[1], "uk")).map(([id, label]) => ({ value: String(id), label })),
            ]} />
        </div>
      )}
      {view !== "day" && (
        <div className="calendar-grid design-surface">
          {weekdays.map((name) => <span className="hint" key={name}>{name}</span>)}
          {Array.from({ length: gridLength }, (_, index) => {
            const key = shiftDay(view === "week" ? week : monthGridStart, index);
            const count = (byDate.get(key)?.length ?? 0) + (completedByDate.get(key)?.length ?? 0);
            return (
              <button type="button" key={key} aria-pressed={key === selected} aria-current={key === today ? "date" : undefined} data-has-trips={count > 0}
                aria-label={`${shortDate.format(dateAt(key))}, виїздів: ${count}`}
                className={view === "month" && key.slice(0, 7) !== selected.slice(0, 7) ? "calendar-outside" : ""}
                onClick={() => { setSelected(key); if (view === "month" && key.slice(0, 7) !== selected.slice(0, 7)) setView("day"); }}>
                {dateAt(key).getUTCDate()}
                {count > 0 && <small>{count}</small>}
              </button>
            );
          })}
        </div>
      )}
      <div className="calendar-day-heading">
        <h2>{shortDate.format(dateAt(selected))}</h2>
        <button type="button" className="chip design-action" onClick={() => onPlan(selected)}>+ Запланувати виїзд</button>
      </div>
      {actionError && <p role="alert">{actionError}</p>}
      {error ? <div role="alert"><p>{error}</p><button className="chip design-action" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Повторити</button></div>
        : !plans ? <p className="hint" role="status">Завантаження…</p>
        : dayPlans.map(renderPlan)}
      {completedError ? <div role="alert"><p>{completedError}</p><button className="chip design-action" onClick={() => setAttempt(value => value + 1)}>Повторити</button></div>
        : !completed ? <p className="hint" role="status">Завантаження виконаних виїздів…</p>
        : dayCompleted.map(renderCompleted)}
      {!error && !completedError && plans && completed && !dayPlans.length && !dayCompleted.length && <p className="hint">На цей день виїздів немає.</p>}
      {undated.length > 0 && <details className="calendar-undated"><summary>Без дати <span className="badge">{undated.length}</span></summary>
        <p className="hint">Щоб виїзд з’явився в календарі, вкажіть дату в його плані у «Дорожньому табелі».</p>
        {undated.map(renderPlan)}
      </details>}
    </section>
  );
}
