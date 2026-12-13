import { useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardList, LockKeyhole, MessageCircle, Plus, ShieldCheck, Sprout, TrendingUp, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/i18n";
import { trpc } from "@/lib/trpc";
import AdminConsoleWorkspace from "./features/AdminConsoleWorkspace";

type View = "Crop calendar" | "Agronomist inbox" | "Admin insights";

export default function CapstoneAdvancedViews({ view, onToast }: { view: View; onToast: (message: string) => void }) {
  if (view === "Crop calendar") return <CropCalendar onToast={onToast} />;
  if (view === "Agronomist inbox") return <AgronomistInbox onToast={onToast} />;
  return <AdminInsights />;
}

function CropCalendar({ onToast }: { onToast: (message: string) => void }) {
  const { t, i18n } = useTranslation(["farm", "common"]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState(new Date().toISOString().slice(0, 10));
  const [cycleCrop, setCycleCrop] = useState("Tomato");
  const [sowingDate, setSowingDate] = useState(new Date().toISOString().slice(0, 10));
  const [harvestDate, setHarvestDate] = useState(new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10));

  const utils = trpc.useUtils();
  const plotsQuery = trpc.farm.plots.list.useQuery();
  const tasksQuery = trpc.farm.planning.tasks.useQuery();
  const cyclesQuery = trpc.farm.cycles.list.useQuery();

  const createTaskMut = trpc.farm.planning.createTask.useMutation({
    onSuccess: () => {
      setNewTaskTitle("");
      void utils.farm.planning.tasks.invalidate();
      onToast("Task added to crop calendar.");
    },
    onError: (e) => onToast(e.message),
  });

  const toggleTaskMut = trpc.farm.planning.completeTask.useMutation({
    onSuccess: () => void utils.farm.planning.tasks.invalidate(),
  });

  const createCycleMut = trpc.farm.cycles.create.useMutation({
    onSuccess: () => {
      void utils.farm.cycles.list.invalidate();
      onToast("Crop cycle created.");
    },
    onError: (e) => onToast(e.message),
  });

  const updateCycleStatusMut = trpc.farm.cycles.updateStatus.useMutation({
    onSuccess: () => {
      void utils.farm.cycles.list.invalidate();
      onToast("Crop cycle marked harvested.");
    },
    onError: (e) => onToast(e.message),
  });

  const scheduleMutation = trpc.farm.cycles.scheduleIrrigation.useMutation({
    onSuccess: () => {
      void cyclesQuery.refetch();
      onToast(t("farm:cropCalendar.scheduled"));
    },
    onError: (error) => onToast(error.message),
  });

  const tasks = tasksQuery.data ?? [];
  const cycles = cyclesQuery.data ?? [];
  const primaryCycle = cycles[0];
  const progressPct = primaryCycle
    ? Math.min(
        100,
        Math.max(
          5,
          Math.round(
            ((Date.now() - new Date(primaryCycle.sowingDate).getTime()) /
              Math.max(86400_000, new Date(primaryCycle.expectedHarvestDate).getTime() - new Date(primaryCycle.sowingDate).getTime())) *
              100,
          ),
        ),
      )
    : 0;

  const grouped = tasks.reduce<Record<string, typeof tasks>>((groups, task) => {
    const date = formatDate(task.dueDate, i18n.language, { weekday: "short", day: "2-digit", month: "short" });
    (groups[date] ??= []).push(task);
    return groups;
  }, {});

  return (
    <div className="advanced-view">
      <div className="advanced-header">
        <div className="advanced-icon green"><CalendarDays size={23} /></div>
        <div>
          <span className="eyebrow">{t("farm:cropCalendar.plannerEyebrow")}</span>
          <h2>{t("farm:cropCalendar.plannerTitle")}</h2>
          <p>{t("farm:cropCalendar.plannerSub")}</p>
        </div>
        <span className="advanced-badge"><Sprout size={13} /> {primaryCycle?.crop || plotsQuery.data?.[0]?.crop || t("common:crops.Tomato")}</span>
      </div>

      {primaryCycle && (
        <div className="season-progress">
          <div>
            <span>{primaryCycle.crop} ({primaryCycle.status})</span>
            <strong>{progressPct}% through season</strong>
          </div>
          <div className="season-track"><span style={{ width: `${progressPct}%` }} /></div>
          <small>Harvest target: {formatDate(primaryCycle.expectedHarvestDate, i18n.language)}</small>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button
              className="secondary-button schedule-button"
              disabled={scheduleMutation.isPending || Boolean(primaryCycle.scheduleCronTaskUid)}
              onClick={() => scheduleMutation.mutate({ id: primaryCycle.id, cron: "0 0 8 * * *" })}
            >
              {primaryCycle.scheduleCronTaskUid ? t("farm:cropCalendar.scheduled") : scheduleMutation.isPending ? t("common:saving") : t("farm:cropCalendar.scheduleDaily")}
            </button>
            {primaryCycle.status === "active" && (
              <button
                className="ghost-btn small-btn"
                onClick={() => updateCycleStatusMut.mutate({ id: primaryCycle.id, status: "harvested" })}
              >
                Mark Harvested
              </button>
            )}
          </div>
        </div>
      )}

      <div className="two-col-grid">
        <div className="bento-card form-stack">
          <strong>Add Calendar Task / Spray / Fertilizer Reminder</strong>
          <div className="inline-form-grid" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <input type="text" style={{ flex: "1 1 200px", minWidth: 0 }} value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="e.g. Apply neem oil + compost top dressing" />
            <input type="date" style={{ minWidth: 135 }} value={newTaskDate} onChange={(e) => setNewTaskDate(e.target.value)} />
            <button
              type="button"
              className="primary-btn small-btn"
              disabled={!newTaskTitle.trim() || createTaskMut.isPending}
              onClick={() => createTaskMut.mutate({ title: newTaskTitle.trim(), dueDate: newTaskDate, detail: "Crop Calendar Task" })}
            >
              <Plus size={14} /> Add
            </button>
          </div>
        </div>

        <div className="bento-card form-stack">
          <strong>Start New Crop Cycle</strong>
          <div className="inline-form-grid" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <select style={{ flex: "1 1 110px" }} value={cycleCrop} onChange={(e) => setCycleCrop(e.target.value)}>
              <option value="Tomato">Tomato</option>
              <option value="Ragi">Ragi</option>
              <option value="Maize">Maize</option>
              <option value="Chilli">Chilli</option>
              <option value="Onion">Onion</option>
              <option value="Groundnut">Groundnut</option>
            </select>
            <input type="date" style={{ minWidth: 135 }} value={sowingDate} onChange={(e) => setSowingDate(e.target.value)} />
            <input type="date" style={{ minWidth: 135 }} value={harvestDate} onChange={(e) => setHarvestDate(e.target.value)} />
            <button
              type="button"
              className="primary-btn small-btn"
              disabled={!plotsQuery.data?.[0]?.id || createCycleMut.isPending}
              onClick={() => plotsQuery.data?.[0]?.id && createCycleMut.mutate({ plotId: plotsQuery.data[0].id, crop: cycleCrop, sowingDate, expectedHarvestDate: harvestDate })}
            >
              Save Cycle
            </button>
          </div>
        </div>
      </div>

      <div className="calendar-columns">
        <div className="calendar-timeline">
          <div className="timeline-label">{t("farm:cropCalendar.thisWeek")}</div>
          {Object.keys(grouped).length === 0 ? (
            <div className="advanced-empty">
              <ClipboardList size={22} />
              <strong>{t("farm:cropCalendar.noTasksTitle")}</strong>
              <span>{t("farm:cropCalendar.noTasksSub")}</span>
            </div>
          ) : (
            Object.entries(grouped).map(([date, dayTasks]) => (
              <div className="calendar-day" key={date}>
                <span className="calendar-date">{date}</span>
                <div className="calendar-day-tasks">
                  {dayTasks.map((task) => (
                    <button
                      type="button"
                      style={{ width: "100%", textAlign: "left" }}
                      className={`calendar-task ${task.status === "completed" ? "completed" : ""}`}
                      key={task.id}
                      onClick={() => toggleTaskMut.mutate({ id: task.id, completed: task.status !== "completed" })}
                    >
                      <span className="calendar-check">{task.status === "completed" && <CheckCircle2 size={15} />}</span>
                      <span>
                        <strong>{task.title}</strong>
                        <small>{task.detail || ""}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="calendar-side">
          <span className="eyebrow">{t("farm:cropCalendar.suggestionsEyebrow")}</span>
          <h3>{t("farm:cropCalendar.suggestionsTitle")}</h3>
          <div className="suggestion"><span className="suggestion-num">01</span><div><strong>Scout after rain</strong><p>Check lower leaves for early blight after showers.</p></div></div>
          <div className="suggestion"><span className="suggestion-num">02</span><div><strong>Feed before fruiting</strong><p>Review nitrogen and potassium levels before fruiting begins.</p></div></div>
          <div className="suggestion"><span className="suggestion-num">03</span><div><strong>Prepare harvest buyer</strong><p>Compare APMC mandi rates 10 days before harvest window.</p></div></div>
        </div>
      </div>
    </div>
  );
}

function AgronomistInbox({ onToast }: { onToast: (message: string) => void }) {
  const { t } = useTranslation(["community", "common"]);
  const inboxQuery = trpc.assistant.inbox.useQuery();
  const markRead = trpc.assistant.markRead.useMutation({ onSuccess: () => { void inboxQuery.refetch(); onToast(t("community:inbox.markRead")); } });
  const cases = inboxQuery.data ?? [];
  return (
    <div className="advanced-view">
      <div className="advanced-header">
        <div className="advanced-icon purple"><UsersRound size={23} /></div>
        <div><span className="eyebrow">{t("community:inbox.pageEyebrow")}</span><h2>{t("community:inbox.expertTitle")}</h2><p>{t("community:inbox.expertSub")}</p></div>
        <span className="advanced-badge"><MessageCircle size={13} /> {cases.length}</span>
      </div>
      <div className="inbox-layout">
        <div className="inbox-list">
          {cases.length === 0 ? (
            <div className="advanced-empty"><MessageCircle size={22} /><strong>{t("community:inbox.emptyTitle")}</strong><span>{t("community:inbox.emptySub")}</span></div>
          ) : (
            cases.map((item) => (
              <button className={`inbox-case ${item.readAt ? "read" : "unread"}`} key={item.id} onClick={() => !item.readAt && markRead.mutate({ id: item.id })}>
                <span className="case-avatar"><Sprout size={16} /></span>
                <span><strong>{item.crop || t("common:crop")}</strong><small>{item.aiCondition || t("community:inbox.sentTitle")}</small><em>{item.agronomistReply || t("community:inbox.waitingReply")}</em></span>
                <span className={`case-status ${item.agronomistReply ? "answered" : "waiting"}`}>{item.agronomistReply ? t("community:inbox.answered") : t("common:pending")}</span>
              </button>
            ))
          )}
        </div>
        <div className="expert-card">
          <ShieldCheck size={24} />
          <span className="eyebrow">{t("community:inbox.safetyFirst")}</span>
          <h3>{t("community:inbox.aiNotFinal")}</h3>
          <p>{t("community:inbox.aiNotFinalDesc")}</p>
        </div>
      </div>
    </div>
  );
}

function AdminInsights() {
  const { t } = useTranslation(["reports"]);
  const summaryQuery = trpc.admin.summary.useQuery();
  if (summaryQuery.isLoading) return <div className="advanced-view"><div className="advanced-empty"><TrendingUp size={22} /><strong>{t("reports:admin.loading")}</strong></div></div>;
  if (summaryQuery.error) return <div className="advanced-view"><div className="advanced-empty restricted"><LockKeyhole size={22} /><strong>{t("reports:admin.restrictedTitle")}</strong><span>{t("reports:admin.restrictedDesc")}</span></div></div>;
  return <AdminConsoleWorkspace />;
}
