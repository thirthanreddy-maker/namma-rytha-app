import { useMemo, useState } from "react";
import { CalendarDays, Check, CircleDollarSign, Droplets, Gauge, Leaf, Plus, Sprout, ThermometerSun, TrendingUp, Waves } from "lucide-react";
import { getIrrigationRecommendation } from "@/lib/capstoneLogic";
import { trpc } from "@/lib/trpc";
import CropCycleWizard from "./CropCycleWizard";

type Props = {
  soilMoisture: number;
  rainProbability: number;
  temperature: number;
  selectedPlot: string;
  onToast: (message: string) => void;
};

export default function CapstoneWorkspace({ soilMoisture, rainProbability, temperature, selectedPlot, onToast }: Props) {
  const [showExpense, setShowExpense] = useState(false);
  const [draft, setDraft] = useState({ label: "", amount: "" });
  const [showCycleForm, setShowCycleForm] = useState(false);
  const [cycleDraft, setCycleDraft] = useState({ plotId: "", crop: "Tomato", sowingDate: "2026-09-01", expectedHarvestDate: "2026-10-29" });

  const plotsQuery = trpc.farm.plots.list.useQuery();
  const readingsQuery = trpc.sensors.readings.useQuery();
  const tasksQuery = trpc.farm.planning.tasks.useQuery();
  const expensesQuery = trpc.farm.finance.expenses.useQuery();
  const financeQuery = trpc.farm.finance.summary.useQuery();
  const cyclesQuery = trpc.farm.cycles.list.useQuery();
  const waterPlanQuery = trpc.irrigationIntel.budgetPlan.useQuery({ availableDailyLiters: 42000, lat: 13.135, lng: 78.132 });
  const marketInput = useMemo(() => ({ commodity: "Tomato" }), []);
  const marketQuery = trpc.market.current.useQuery(marketInput);

  const trpcUtils = trpc.useUtils();
  const createCycleMutation = trpc.farm.cycles.create.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.cycles.list.invalidate();
      setShowCycleForm(false);
      onToast("Crop cycle saved.");
    },
    onError: (error) => onToast(error.message),
  });
  const completeTaskMutation = trpc.farm.planning.completeTask.useMutation({
    onSuccess: () => void trpcUtils.farm.planning.tasks.invalidate(),
  });
  const createTaskMutation = trpc.farm.planning.createTask.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.planning.tasks.invalidate();
      onToast("Crop task saved.");
    },
  });
  const addExpenseMutation = trpc.farm.finance.addExpense.useMutation({
    onSuccess: () => {
      void trpcUtils.farm.finance.expenses.invalidate();
      void trpcUtils.farm.finance.summary.invalidate();
      setDraft({ label: "", amount: "" });
      setShowExpense(false);
      onToast("Expense recorded in farm ledger.");
    },
  });

  const threshold = selectedPlot.includes("Ragi") ? 38 : 35;
  const persistedReading = readingsQuery.data?.[0];
  const displayedMoisture = persistedReading?.moisture ?? soilMoisture;
  const recommendation = useMemo(() => getIrrigationRecommendation(displayedMoisture, threshold, rainProbability), [displayedMoisture, rainProbability, threshold]);

  const tasksList = tasksQuery.data ?? [];
  const completed = tasksList.filter((t) => t.status === "completed").length;
  const expensesList = expensesQuery.data ?? [];
  const trackedCost = financeQuery.data?.expenses ?? 0;
  const weeklySavedL = waterPlanQuery.data?.plan?.weeklySavedVsFloodLiters ?? 0;

  const addExpense = () => {
    const amount = Number(draft.amount);
    if (!draft.label.trim() || !amount || amount <= 0) return;
    addExpenseMutation.mutate({ category: "Seed", label: draft.label.trim(), amount: Math.round(amount) });
  };

  const createCycle = () => {
    const plotId = Number(cycleDraft.plotId || plotsQuery.data?.[0]?.id);
    if (!plotId) {
      onToast("Add a plot before creating a crop cycle.");
      return;
    }
    createCycleMutation.mutate({ plotId, crop: cycleDraft.crop, sowingDate: cycleDraft.sowingDate, expectedHarvestDate: cycleDraft.expectedHarvestDate });
  };

  return (
    <div className="capstone-workspace">
      <div className="capstone-banner">
        <div>
          <span className="eyebrow light"><span className="live-dot" /> FIELD OPERATIONS LAB</span>
          <h2>Make every field decision measurable.</h2>
          <p>One command center for sensors, water, farm work, and crop economics.</p>
        </div>
        <div className="capstone-banner-mark"><Sprout size={28} /></div>
      </div>

      <div className="capstone-grid capstone-grid-main">
        <section className="panel capstone-cycle-card">
          <div className="panel-title">
            <div>
              <span className="eyebrow">PERSISTENT CROP CYCLE</span>
              <h3>Season milestones</h3>
              <p>{cyclesQuery.data?.length ? `${cyclesQuery.data.length} cycle(s) tracked` : "Create your first crop cycle"}</p>
            </div>
            <Sprout className="muted-icon" size={21} />
          </div>
          {cyclesQuery.data?.length ? (
            <div className="capstone-cycle-row">
              <span className="sensor-badge tomato">C</span>
              <span>
                <strong>{cyclesQuery.data[0]?.crop}</strong>
                <small>Sowing {new Date(cyclesQuery.data[0]!.sowingDate).toLocaleDateString("en-IN")} · Harvest {new Date(cyclesQuery.data[0]!.expectedHarvestDate).toLocaleDateString("en-IN")}</small>
              </span>
              <b className="sensor-good">{cyclesQuery.data[0]?.scheduleCronTaskUid ? "Scheduled" : "Active"}</b>
            </div>
          ) : (
            <p className="capstone-muted-copy">Persist season dates once, then track tasks and irrigation schedules around them.</p>
          )}
          {showCycleForm ? (
            <CropCycleWizard plots={plotsQuery.data ?? []} draft={cycleDraft} isPending={createCycleMutation.isPending} onChange={setCycleDraft} onCancel={() => setShowCycleForm(false)} onSubmit={createCycle} />
          ) : (
            <button className="secondary-button" onClick={() => setShowCycleForm(true)}>Create crop cycle <Plus size={15} /></button>
          )}
        </section>

        <section className="panel capstone-market-card">
          <div className="panel-title">
            <div>
              <span className="eyebrow">{marketQuery.data?.isLiveData ? "LIVE MANDI FEED" : "BENCHMARK MANDI SNAPSHOT"}</span>
              <h3>Tomato price signal</h3>
              <p>{marketQuery.data?.isLiveData ? `Live (${marketQuery.data.source})` : "Demo benchmark · configure CEDA / data.gov.in key"}</p>
            </div>
            <TrendingUp className="muted-icon" size={21} />
          </div>
          <div className="capstone-market-list">
            {(marketQuery.data?.records ?? []).slice(0, 3).map((row) => (
              <div key={row.mandi}>
                <span><strong>{row.mandi}</strong><small>{row.arrivalDate || "Latest"}</small></span>
                <b>₹{row.modalPrice.toLocaleString("en-IN")}<small>/ quintal</small></b>
              </div>
            ))}
          </div>
          <button
            className="panel-link"
            onClick={() => {
              void marketQuery.refetch();
              onToast(marketQuery.data?.configured ? "Market prices refreshed." : "Refreshed benchmark (add market API key in .env for live quotes).");
            }}
          >
            Refresh market signal <TrendingUp size={14} />
          </button>
        </section>
      </div>

      <div className="capstone-grid capstone-grid-four">
        <div className="capstone-stat">
          <span className="capstone-stat-icon blue"><Gauge size={17} /></span>
          <small>SOIL MOISTURE</small>
          <strong>{persistedReading ? `${displayedMoisture}%` : "No reading"}</strong>
          <em>{persistedReading ? `${persistedReading.source === "sensor" ? "Hardware sensor" : "Simulated sensor"}` : "Connect IoT sensor"}</em>
        </div>
        <div className="capstone-stat">
          <span className="capstone-stat-icon amber"><ThermometerSun size={17} /></span>
          <small>TEMPERATURE</small>
          <strong>{temperature}°C</strong>
          <em>Open-Meteo weather</em>
        </div>
        <div className="capstone-stat">
          <span className="capstone-stat-icon green"><Waves size={17} /></span>
          <small>WATER SAVED VS FLOOD</small>
          <strong>{weeklySavedL.toLocaleString("en-IN")} L</strong>
          <em>Calculated from ET0 & drip log</em>
        </div>
        <div className="capstone-stat">
          <span className="capstone-stat-icon purple"><TrendingUp size={17} /></span>
          <small>NET RECORDED P&amp;L</small>
          <strong>₹{(financeQuery.data?.profit ?? 0).toLocaleString("en-IN")}</strong>
          <em>{expensesList.length} tracked expenses</em>
        </div>
      </div>

      <div className="capstone-grid capstone-grid-main">
        <section className={`panel capstone-recommendation ${recommendation.tone}`}>
          <div className="panel-title"><div><span className="eyebrow">EXPLAINABLE IRRIGATION</span><h3>{recommendation.label}</h3></div><Droplets size={23} /></div>
          <p>{recommendation.detail}</p>
          <div className="capstone-facts"><span>Moisture <strong>{displayedMoisture}%</strong></span><span>Trigger <strong>{threshold}%</strong></span><span>Rain chance <strong>{rainProbability}%</strong></span></div>
          <div className="capstone-actions">
            <button
              className="primary-button"
              onClick={() => createTaskMutation.mutate({ title: `${recommendation.label}: ${selectedPlot}`, detail: recommendation.detail.slice(0, 120), dueDate: new Date().toISOString() })}
            >
              {recommendation.tone === "amber" ? "Add irrigation task" : "Save reminder"}
            </button>
          </div>
        </section>

        <section className="panel capstone-sensor-panel">
          <div className="panel-title"><div><span className="eyebrow">IOT SENSOR NETWORK</span><h3>Plot health at a glance</h3></div><span className="sensor-online"><span className="online-dot" /> {plotsQuery.data?.length ?? 0} plots</span></div>
          <div className="capstone-sensor-list">
            {(plotsQuery.data ?? []).slice(0, 3).map((plot) => {
              const r = (readingsQuery.data ?? []).find((x) => x.plotId === plot.id);
              return (
                <div className="capstone-sensor-row" key={plot.id}>
                  <span className="sensor-badge tomato">{plot.crop.slice(0, 1).toUpperCase()}</span>
                  <span>
                    <strong>{plot.name}</strong>
                    <small>{r ? `Moisture ${r.moisture}% · battery ${r.battery}%` : "Waiting for first sensor reading"}</small>
                  </span>
                  <b className="sensor-good">{r ? (r.source === "sensor" ? "Live HW" : "Simulated") : "Pending"}</b>
                </div>
              );
            })}
          </div>
          <small className="data-source-note">{persistedReading ? `Latest reading at ${new Date(persistedReading.recordedAt).toLocaleTimeString()}` : "Register an ESP32 node or run simulator under IoT Sensors"}</small>
        </section>
      </div>

      <div className="capstone-grid capstone-grid-main">
        <section className="panel">
          <div className="panel-title"><div><span className="eyebrow">PERSISTENT TASKS</span><h3>Next field actions</h3><p>{completed} of {tasksList.length} complete</p></div><CalendarDays className="muted-icon" size={21} /></div>
          <div className="capstone-task-list">
            {tasksList.map((task) => (
              <button
                className={`capstone-task ${task.status === "completed" ? "done" : ""}`}
                key={task.id}
                onClick={() => completeTaskMutation.mutate({ id: task.id, completed: task.status !== "completed" })}
              >
                <span className="capstone-task-check">{task.status === "completed" && <Check size={13} />}</span>
                <span><strong>{task.title}</strong><small>{task.detail || new Date(task.dueDate).toLocaleDateString("en-IN")}</small></span>
              </button>
            ))}
          </div>
          <button className="panel-link" onClick={() => createTaskMutation.mutate({ title: `Scout ${selectedPlot} canopy & drip lines`, detail: "Field check", dueDate: new Date().toISOString() })}>
            <Plus size={14} /> Add quick crop-cycle task
          </button>
        </section>

        <section className="panel">
          <div className="panel-title"><div><span className="eyebrow">CROP ECONOMICS</span><h3>Profit planner</h3><p>Live ledger from database</p></div><CircleDollarSign className="muted-icon" size={21} /></div>
          <div className="capstone-finance-total">
            <div><small>TRACKED COST</small><strong>₹{trackedCost.toLocaleString("en-IN")}</strong></div>
            <span className="positive">Sales: ₹{(financeQuery.data?.sales ?? 0).toLocaleString("en-IN")}</span>
          </div>
          <div className="capstone-expense-list">
            {expensesList.slice(0, 5).map((expense) => (
              <div key={expense.id}><span>{expense.label} ({expense.category})</span><strong>₹{expense.amount.toLocaleString("en-IN")}</strong></div>
            ))}
          </div>
          {showExpense ? (
            <div className="capstone-expense-form">
              <input value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="Expense name" />
              <input value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} inputMode="numeric" placeholder="Amount ₹" />
              <button className="primary-button" onClick={addExpense}>Add</button>
            </div>
          ) : (
            <button className="secondary-button full-width" onClick={() => setShowExpense(true)}>Log an expense <Plus size={15} /></button>
          )}
        </section>
      </div>

      <div className="capstone-next-step">
        <Leaf size={18} />
        <span><strong>Ecosystem Status:</strong> Real-time WebSocket/SSE telemetry, Soil NPK scoring, and farmer-authorized irrigation safety checks are active.</span>
      </div>
    </div>
  );
}
