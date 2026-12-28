import { lazy, Suspense } from "react";
import { iconText } from "./components/RoadIcon";
import { TripCalendar } from "./screens/TripCalendar";
import { ThemeToggle } from "./components/ThemeToggle";
import { AdminMenu } from "./components/AdminMenu";
import { useAppFeatures } from "./lib/features";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { initTelegramApp, getInitDataUser } from "./lib/telegram";
import { api, subscribeAuthFailure, type Me, type TripPlan } from "./lib/api";
import { startAutomaticDraftRetry, retryAuthenticatedTripDrafts } from './lib/draftMirror';
import { onAppResume } from './lib/resume';
import { Menu, type Screen } from "./screens/Menu";
import { AdditionalMileage } from "./screens/AdditionalMileage";
import { AdminUsers } from "./screens/AdminUsers";
import { Cars } from "./screens/Cars";
import { Logistics } from "./screens/Logistics";
import { MaterialRequests } from "./screens/MaterialRequests";
import { Materials } from "./screens/Materials";
import { Stats } from "./screens/Stats";
import { AdminOverview } from "./screens/AdminOverview";
import { RoadTimesheet } from "./screens/RoadTimesheet";
import { RetroEntry } from "./screens/RetroEntry";
import { Approval } from "./screens/Approval";
import { ComingSoon } from "./screens/ComingSoon";
import { ActionLog } from "./screens/ActionLog";
import { SyncStatusPill } from "./components/SyncStatusPill";
import { startTracking, setTrackContext } from "./lib/track";

// Set by the "📄 Відкрити звіт" button on an admin's Telegram notification
// (see notifyAdmins in the server) -- opens straight to that report inside
// the SAME app (not a standalone page), so the admin can still reach every
// other menu item afterwards via the normal back button.
function readApprovalDeepLink(): { date: string; foremanTgId: number } | null {
  const params = new URLSearchParams(window.location.search);
  const date = params.get("approveDate");
  const foremanTgId = Number(params.get("approveForeman"));
  if (!date || !foremanTgId) return null;
  return { date, foremanTgId };
}

const ObjectsMap = lazy(() => import("./features/objects-map/ObjectsMap").then(module => ({ default: module.ObjectsMap })));

export default function App() {
  const { backdatedEntryEnabled, refreshFeatures, setBackdatedEntryEnabled, newDesignEnabled, setNewDesignEnabled } = useAppFeatures();
  const [calendarEditPlan, setCalendarEditPlan] = useState<TripPlan | null>(null);
  const [calendarPlanDate, setCalendarPlanDate] = useState<string | null>(null);
  const [materialRequestMode,setMaterialRequestMode]=useState<"create"|"list">("list");
  const [screen, setScreen] = useState<Screen>("menu");
  const [toast, setToast] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const foremanManualHoursEnabled = false;
  const isAdmin = !authError && me?.role === "ADMIN";
  const canEnterHours = isAdmin || foremanManualHoursEnabled;
  useLayoutEffect(() => {
    if (newDesignEnabled) document.documentElement.dataset.design = "new";
    return () => { delete document.documentElement.dataset.design; };
  }, [newDesignEnabled]);

  const identityRefreshRef=useRef<Promise<void>|null>(null);
  const [approvalFocus, setApprovalFocus] = useState<{ date: string; foremanTgId: number } | null>(null);

  // Журнал дій. Тимчасово, на час обкатки: один слухач на весь застосунок
  // замість виклику в кожній кнопці.
  useEffect(() => {
    startTracking();
    return startAutomaticDraftRetry();
  }, []);

  async function refreshIdentity() {
    if(identityRefreshRef.current)return identityRefreshRef.current;
    const task=(async()=>{
      setAuthLoading(true);
      try {
        setMe(await api.get<Me>('/api/me'));setAuthError('');
        void refreshFeatures();
        await retryAuthenticatedTripDrafts();
        window.dispatchEvent(new Event('greenhand-session-ready'));
      }catch(error){setAuthError((error as Error).message);}
      finally{setAuthLoading(false);}
    })();
    identityRefreshRef.current=task;
    try{await task;}finally{identityRefreshRef.current=null;}
  }
  useEffect(() => subscribeAuthFailure(setAuthError), []);
  useEffect(() => onAppResume(() => {void refreshIdentity();}), []);

  useEffect(() => {
    setTrackContext({ screen });
  }, [screen]);

  useEffect(() => {
    initTelegramApp();
    api
      .get<Me>("/api/me")
      .then((m) => {
        setMe(m);
        void refreshFeatures();
        setAuthError('');
        const deepLink = readApprovalDeepLink();
        if (deepLink && m.role === "ADMIN") {
          setApprovalFocus(deepLink);
          setScreen("approval");
        } else if (new URLSearchParams(window.location.search).get("openMaterialRequests")) {
          setScreen("materialRequests");
        } else if (new URLSearchParams(window.location.search).get("openPlans")) {
          // From the "вам заплановано виїзд" notification: land on the road
          // timesheet index, where the planned trips are listed.
          setScreen("roadTimesheet");
        }
        // Deep-link params only matter for this one initial open -- strip them
        // so navigating back to the menu and reopening "Затвердження" later
        // (or just reloading) starts at the plain, unfocused list.
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch(error => setAuthError((error as Error).message))
      .finally(() => setAuthLoading(false));
  }, []);

  function showSavedToast() {
    setToast("✅ Збережено");
    setTimeout(() => setToast(null), 2000);
    setScreen("menu");
  }

  const user = getInitDataUser();
  const goMenu = () => setScreen("menu");
  const authPanel = <div className="empty-state" role="alert">
    {authLoading && <img className="brand-loading-logo" src="/brand-logo.jpg" alt="Ландшафтний острів" />}
    <h2>{authLoading ? 'Перевіряємо вхід…' : 'Потрібно перевірити вхід'}</h2>
    {authLoading && <div className="brand-loading-track" aria-hidden="true" />}
    {authError && <p>{authError}</p>}
    {me && <p>Відкритий редактор збережено в цій вкладці. Непідтверджені зміни не закривайте.</p>}
    <button disabled={authLoading} onClick={() => {void refreshIdentity();}}>Повторити перевірку входу</button>
  </div>;
  if(!me)return <><ThemeToggle />{authPanel}</>;

  return (
    <>
      <ThemeToggle
        onCalendar={me.role !== "ADMIN" && screen === "menu" && !authError ? () => setScreen("calendar") : undefined}
        accessory={isAdmin && screen === "menu" ? (
          <AdminMenu backdatedEntryEnabled={backdatedEntryEnabled}
            onBackdatedChange={setBackdatedEntryEnabled} newDesign={newDesignEnabled} onDesignChange={setNewDesignEnabled}
            onCalendar={() => setScreen("calendar")} onMap={() => setScreen("objectsMap")} onCars={() => setScreen("cars")} onMileage={() => setScreen("additionalMileage")} onUsers={() => setScreen("users")} />
        ) : undefined}
      />
      <SyncStatusPill />
      {authError && authPanel}
      {/* Hide, never unmount an editor with an unsaved in-memory snapshot. */}
      <div style={authError ? {display:'none'} : undefined}>
      {toast && <div className="toast"><svg className="brand-toast-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12l5 5L20 5" fill="none" stroke="#c5e878" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>{newDesignEnabled ? toast.replace(/^✅\s*/, "") : iconText(toast)}</div>}

      {screen === "menu" && <Menu userName={user?.first_name} isAdmin={me?.role === "ADMIN"} onNavigate={(next) => { setCalendarPlanDate(null); setScreen(next); }} />}
      {screen === "calendar" && <TripCalendar initialDate={calendarPlanDate} onBack={() => {
        setCalendarPlanDate(null);
        goMenu();
      }} isAdmin={me.role === "ADMIN"} onPlan={(date, plan) => {
        setCalendarEditPlan(plan ?? null);
        setCalendarPlanDate(date);
        setScreen("roadTimesheet");
      }} />}
      {screen === "additionalMileage" && isAdmin && <AdditionalMileage onBack={goMenu} />}
      {screen === "users" && isAdmin && <AdminUsers onBack={goMenu} myId={String(me.tgId)} />}
      {screen === "cars" && isAdmin && <Cars onBack={goMenu} />}
      {screen === "logistics" && <Logistics onBack={goMenu} onSaved={showSavedToast} />}
      {screen === "materialRequests" && <MaterialRequests mode={materialRequestMode} onBack={()=>setScreen("materials")} />}
      {screen === "materials" && <Materials onBack={goMenu} onSaved={showSavedToast} onRequests={mode=>{setMaterialRequestMode(mode);setScreen("materialRequests");}} />}
      {screen === "roadTimesheet" && (
        <RoadTimesheet
          canEnterHours={canEnterHours}
          onBack={calendarPlanDate ? () => setScreen("calendar") : goMenu}
          startPlanDate={calendarPlanDate}
          startEditPlan={calendarPlanDate ? calendarEditPlan : null}
          onPlannerExit={calendarPlanDate ? (savedDate) => {
            if (savedDate) setCalendarPlanDate(savedDate);
            setCalendarEditPlan(null);
            setScreen("calendar");
          } : undefined}
          onSaved={showSavedToast}
          backdatedEntryEnabled={backdatedEntryEnabled}
          onOpenRetro={() => { if (backdatedEntryEnabled) setScreen("roadTimesheetRetro"); }}
          isAdmin={me?.role === "ADMIN"}
          myPib={me?.pib ?? ""}
        />
      )}
      {screen === "roadTimesheetRetro" && <RetroEntry canEnterHours={canEnterHours} onBack={() => setScreen("roadTimesheet")} onSaved={showSavedToast} />}
      {screen === "stats" && <Stats onBack={goMenu} isAdmin={me?.role === "ADMIN"} />}
      {screen === "adminOverview" && <AdminOverview onBack={goMenu} />}
      {screen === "actionLog" && <ActionLog onBack={goMenu} />}
      {screen === "objectsMap" && isAdmin && <Suspense fallback={<p className="hint">Завантаження карти…</p>}><ObjectsMap onBack={goMenu} /></Suspense>}
      {screen === "tools" && <ComingSoon title="🧰 Інструменти" onBack={goMenu} />}
      {screen === "approval" && (
        <Approval
          onBack={goMenu}
          focusDate={approvalFocus?.date}
          focusForeman={approvalFocus?.foremanTgId}
          isAdmin={me?.role === "ADMIN"}
        />
      )}
      </div>
    </>
  );
}
