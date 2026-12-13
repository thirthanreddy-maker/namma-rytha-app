import { FormEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, CloudRain, Droplets, Plus, Power, RefreshCw, ShieldAlert, Waves } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/i18n";
import { trpc } from "@/lib/trpc";

type Props = {
  lat: number;
  lng: number;
  onToast: (message: string) => void;
};

export default function WaterBudgetPlanner({ lat, lng, onToast }: Props) {
  const { t, i18n } = useTranslation(["irrigation", "common"]);
  const [availableLiters, setAvailableLiters] = useState(32000);
  const [logPlot, setLogPlot] = useState("Plot A · Tomato");
  const [logLiters, setLogLiters] = useState("11500");
  const [logMethod, setLogMethod] = useState<"drip" | "sprinkler" | "flood">("drip");

  const [schedulePlotId, setSchedulePlotId] = useState<number>(0);
  const [minThreshold, setMinThreshold] = useState("38");
  const [targetMoisture, setTargetMoisture] = useState("58");
  const [durationMins, setDurationMins] = useState("35");
  const [preferredWindow, setPreferredWindow] = useState("06:00 - 07:30");
  const [autoHoldOnRain, setAutoHoldOnRain] = useState(true);
  const [pumpAuthorized, setPumpAuthorized] = useState(false);
  const [safetyMax, setSafetyMax] = useState("78");
  const [confirmTriggerAuth, setConfirmTriggerAuth] = useState(false);

  const plotsQuery = trpc.farm.plots.list.useQuery();
  const queryInput = useMemo(() => ({ availableDailyLiters: availableLiters, lat, lng }), [availableLiters, lat, lng]);
  const budgetQuery = trpc.irrigationIntel.budgetPlan.useQuery(queryInput, { refetchOnWindowFocus: false });
  const schedulesQuery = trpc.irrigationIntel.schedules.useQuery();
  const historyQuery = trpc.irrigationIntel.history.useQuery();

  const utils = trpc.useUtils();

  const logMutation = trpc.irrigationIntel.logUsage.useMutation({
    onSuccess: () => {
      void utils.irrigationIntel.budgetPlan.invalidate();
      onToast("Water usage logged and savings updated.");
    },
    onError: (err) => onToast(err.message),
  });

  const saveScheduleMut = trpc.irrigationIntel.saveSchedule.useMutation({
    onSuccess: () => {
      void utils.irrigationIntel.schedules.invalidate();
      onToast("Irrigation schedule & threshold rules saved.");
    },
    onError: (err) => onToast(err.message),
  });

  const triggerMut = trpc.irrigationIntel.trigger.useMutation({
    onSuccess: (res) => {
      void utils.irrigationIntel.history.invalidate();
      void utils.irrigationIntel.budgetPlan.invalidate();
      setConfirmTriggerAuth(false);
      onToast(res.safetyNote);
    },
    onError: (err) => onToast(err.message),
  });

  const plots = plotsQuery.data ?? [];
  const activePlotId = schedulePlotId || plots[0]?.id || 0;
  const activePlot = plots.find((p) => p.id === activePlotId) ?? plots[0];
  const schedules = (schedulesQuery.data ?? []) as Array<Record<string, unknown>>;
  const history = (historyQuery.data ?? []) as Array<Record<string, unknown>>;

  const plan = budgetQuery.data?.plan;
  const weather = budgetQuery.data?.weather;
  const logs = budgetQuery.data?.logs ?? [];

  const weeklyChart = (weather?.daily ?? []).map((d) => ({
    day: d.date.slice(5),
    "ET0 Crop Need (mm)": d.et0Mm,
    "Forecast Rain (mm)": d.rainMm,
  }));

  const handleSaveSchedule = (e: FormEvent) => {
    e.preventDefault();
    if (!activePlot) {
      onToast("Please add a plot first.");
      return;
    }
    saveScheduleMut.mutate({
      plotId: activePlot.id,
      crop: activePlot.crop,
      growthStage: activePlot.growthStage || "Flowering",
      minMoistureThreshold: Number(minThreshold) || 38,
      targetMoisture: Number(targetMoisture) || 55,
      preferredWindow,
      durationMinutes: Number(durationMins) || 35,
      autoHoldOnRain,
      pumpAuthorized,
      safetyMaxMoisture: Number(safetyMax) || 78,
      isActive: true,
    });
  };

  return (
    <div className="rytha-module-stack" style={{ marginTop: 18 }}>
      <section className="panel">
        <div className="panel-title">
          <div>
            <span className="eyebrow">{t("irrigation:waterBudget.eyebrow")}</span>
            <h3>{t("irrigation:waterBudget.title")}</h3>
            <p>
              {plan?.weatherSource === "live" ? t("irrigation:liveOpenMeteo") : t("irrigation:savedFallback")} ({plan?.et0DailyMm ?? 4.3} mm/day)
            </p>
          </div>
          <Waves size={21} className="muted-icon" />
        </div>

        <div className="agri-photo-card" style={{ marginBottom: 14, flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
          <img src="/images/drip-irrigation-soil.jpg" alt="Precision drip emitter watering red loam soil" style={{ width: 220, height: 120, objectFit: "cover" }} />
          <div className="agri-photo-card-body" style={{ flex: 1, minWidth: 220 }}>
            <strong>Precision Drip Efficiency &amp; Rain Hold Protection</strong>
            <small>Schedules combine real-time soil moisture probes, FAO ET0 evapotranspiration, and 48-hour rainfall probability before permitting pump control.</small>
          </div>
        </div>

        <div className="budget-control-bar">
          <label className="budget-slider-label">
            <div>
              <span>{t("irrigation:waterBudget.availableDaily")}</span>
              <strong>{formatNumber(availableLiters, i18n.language)} {t("common:liters")}</strong>
            </div>
            <input
              type="range"
              min={5000}
              max={100000}
              step={1000}
              value={availableLiters}
              onChange={(e) => setAvailableLiters(Number(e.target.value))}
            />
          </label>
          {plan && (
            <div className={`budget-status-card ${plan.farmSurplusOrDeficitLiters >= 0 ? "surplus" : "deficit"}`}>
              <small>{t("irrigation:waterBudget.surplusDeficit")}</small>
              <strong>
                {plan.farmSurplusOrDeficitLiters >= 0 ? "+" : ""}
                {formatNumber(plan.farmSurplusOrDeficitLiters, i18n.language)} {t("common:liters")}
              </strong>
              <span>{formatNumber(plan.weeklySavedVsFloodLiters, i18n.language)} {t("common:liters")}</span>
            </div>
          )}
        </div>

        {budgetQuery.isLoading ? (
          <div className="history-empty"><RefreshCw className="spin" size={18} /><span>Computing ET0 crop water demands…</span></div>
        ) : plan ? (
          <div className="water-allocations-list">
            {plan.allocations.map((alloc) => (
              <div key={alloc.plotName} className="water-alloc-row">
                <div className="water-alloc-main">
                  <div className="water-alloc-head">
                    <strong>{alloc.plotName}</strong>
                    <span className={`status-pill ${alloc.coveragePct >= 95 ? "green" : alloc.coveragePct >= 70 ? "blue" : "amber"}`}>
                      {alloc.coveragePct}% covered · {alloc.waterSensitivity} priority
                    </span>
                  </div>
                  <small>
                    {alloc.areaAcres} acres · {alloc.growthStage} (Kc {alloc.kc}) · Moisture {alloc.soilMoisturePct}% · {alloc.recommendedWindow}
                  </small>
                  <div className="coverage-track">
                    <span style={{ width: `${alloc.coveragePct}%` }} />
                  </div>
                </div>
                <div className="water-alloc-numbers">
                  <div><small>ALLOCATED</small><b>{alloc.allocatedLitersPerDay.toLocaleString("en-IN")} L</b></div>
                  <div><small>REQUIRED</small><span>{alloc.requiredLitersPerDay.toLocaleString("en-IN")} L</span></div>
                  <div>
                    <small>BALANCE</small>
                    <em className={alloc.deficitOrSurplusLiters >= 0 ? "positive" : "negative"}>
                      {alloc.deficitOrSurplusLiters >= 0 ? "Balanced" : `${alloc.deficitOrSurplusLiters.toLocaleString("en-IN")} L`}
                    </em>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Crop-Specific Threshold Schedules & Safe Pump Control */}
      <div className="rytha-two-col">
        <form className="panel form-stack" onSubmit={handleSaveSchedule}>
          <div className="panel-title">
            <div>
              <span className="eyebrow">CROP THRESHOLDS & SAFETY GUARDS</span>
              <h3>Configure Smart Irrigation Schedule</h3>
            </div>
            <ShieldAlert size={19} className="muted-icon" />
          </div>

          <label className="field-label">
            <span>Select Plot</span>
            <select value={activePlotId} onChange={(e) => setSchedulePlotId(Number(e.target.value))}>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.crop})</option>
              ))}
            </select>
          </label>

          <div className="three-col-grid">
            <label className="field-label">
              <span>Min Moisture (%)</span>
              <input type="number" min={10} max={85} value={minThreshold} onChange={(e) => setMinThreshold(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Target Moisture (%)</span>
              <input type="number" min={20} max={95} value={targetMoisture} onChange={(e) => setTargetMoisture(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Safety Max (%)</span>
              <input type="number" min={45} max={95} value={safetyMax} onChange={(e) => setSafetyMax(e.target.value)} />
            </label>
          </div>

          <div className="two-col-grid">
            <label className="field-label">
              <span>Preferred Window</span>
              <input type="text" value={preferredWindow} onChange={(e) => setPreferredWindow(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Duration (minutes)</span>
              <input type="number" min={5} max={240} value={durationMins} onChange={(e) => setDurationMins(e.target.value)} />
            </label>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={autoHoldOnRain} onChange={(e) => setAutoHoldOnRain(e.target.checked)} />
            Automatic rain-hold when rain probability &ge; 60%
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={pumpAuthorized} onChange={(e) => setPumpAuthorized(e.target.checked)} />
            Allow authorized relay control on this plot (safety-checked)
          </label>

          <button type="submit" className="primary-btn" disabled={saveScheduleMut.isPending}>
            {saveScheduleMut.isPending ? "Saving..." : "Save Schedule & Safety Rules"}
          </button>
        </form>

        <section className="panel">
          <div className="panel-title">
            <div>
              <span className="eyebrow">FARMER-AUTHORIZED IRRIGATION CONTROL</span>
              <h3>Run Safety-Checked Irrigation Cycle</h3>
            </div>
            <Power size={19} className="muted-icon" />
          </div>

          <p className="settings-help">
            Hardware activation is blocked unless pump relay control is enabled for the plot, soil moisture is below safety maximum, and rain hold is clear.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: 10, borderRadius: 10, background: "var(--green-soft)" }}>
              <input type="checkbox" checked={confirmTriggerAuth} onChange={(e) => setConfirmTriggerAuth(e.target.checked)} />
              <span>I explicitly authorize starting irrigation for <strong>{activePlot?.name ?? "selected plot"}</strong></span>
            </label>

            <button
              type="button"
              className="primary-btn"
              disabled={!activePlot || !confirmTriggerAuth || triggerMut.isPending}
              onClick={() =>
                activePlot &&
                triggerMut.mutate({
                  plotId: activePlot.id,
                  farmerAuthorizedConfirmed: confirmTriggerAuth,
                  rainProbability: weather?.rainProbability ?? 0,
                  durationMinutes: Number(durationMins) || 30,
                })
              }
            >
              <Power size={15} /> {triggerMut.isPending ? "Running safety checks..." : "Start Authorized Irrigation"}
            </button>

            {schedules.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <small><strong>Active Plot Schedules ({schedules.length})</strong></small>
                {schedules.slice(0, 3).map((s) => (
                  <div key={String(s.id)} className="saved-scenario-row" style={{ marginTop: 6 }}>
                    <div>
                      <strong>{String(s.crop)} (Plot #{String(s.plotId)})</strong>
                      <small>Min {String(s.minMoistureThreshold)}% · Max {String(s.safetyMaxMoisture)}% · {s.pumpAuthorized ? "Pump Authorized" : "Read-only"}</small>
                    </div>
                    <span className="micro-tag">{String(s.preferredWindow)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 7-day ET0 chart & Water Consumption History */}
      <div className="rytha-two-col">
        <section className="panel">
          <div className="panel-title">
            <div>
              <span className="eyebrow">7-DAY EVAPOTRANSPIRATION VS RAIN</span>
              <h3>Moisture deficit & surplus outlook</h3>
            </div>
            <CloudRain size={19} className="muted-icon" />
          </div>
          <div className="rytha-chart-box">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={weeklyChart} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="ET0 Crop Need (mm)" fill="#d6953a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Forecast Rain (mm)" fill="#3b8ea5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-title">
            <div>
              <span className="eyebrow">TRACK WATER CONSUMPTION</span>
              <h3>Log today&apos;s irrigation run</h3>
            </div>
            <Droplets size={19} className="muted-icon" />
          </div>
          <div className="water-log-form">
            <label>
              Plot
              <select value={logPlot} onChange={(e) => setLogPlot(e.target.value)}>
                {(plan?.allocations ?? []).map((a) => (
                  <option key={a.plotName} value={a.plotName}>{a.plotName}</option>
                ))}
                {!plan?.allocations?.length && <option value="Plot A · Tomato">Plot A · Tomato</option>}
              </select>
            </label>
            <label>
              Liters applied
              <input type="number" min={100} value={logLiters} onChange={(e) => setLogLiters(e.target.value)} />
            </label>
            <label>
              Method
              <select value={logMethod} onChange={(e) => setLogMethod(e.target.value as typeof logMethod)}>
                <option value="drip">Drip irrigation (88% eff.)</option>
                <option value="sprinkler">Sprinkler (75% eff.)</option>
                <option value="flood">Flood / Furrow (55% eff.)</option>
              </select>
            </label>
            <button
              className="primary-button full-width"
              disabled={logMutation.isPending}
              onClick={() => {
                const rec = plan?.allocations.find((a) => a.plotName === logPlot)?.requiredLitersPerDay ?? 12000;
                logMutation.mutate({
                  plotName: logPlot,
                  litersUsed: Math.max(100, Number(logLiters) || 1000),
                  litersRecommended: rec,
                  method: logMethod,
                });
              }}
            >
              <Plus size={14} /> {logMutation.isPending ? "Logging…" : "Record water usage"}
            </button>
          </div>

          {(history.length > 0 || logs.length > 0) && (
            <div className="saved-scenarios-list" style={{ marginTop: 14 }}>
              {history.slice(0, 3).map((h) => (
                <div key={`h-${String(h.id)}`} className="saved-scenario-row">
                  <div>
                    <strong><CheckCircle2 size={12} /> {String(h.triggeredBy)} · Plot #{String(h.plotId)}</strong>
                    <small>{String(h.safetyNote || h.method)}</small>
                  </div>
                  <span className={`status-pill ${h.status === "completed" ? "green" : "amber"}`}>
                    {h.status === "completed" ? `${Number(h.litersApplied).toLocaleString("en-IN")} L` : "Safety Blocked"}
                  </span>
                </div>
              ))}
              {logs.slice(0, 2).map((l) => (
                <div key={`l-${l.id}`} className="saved-scenario-row">
                  <div>
                    <strong>{l.plotName}</strong>
                    <small>{l.method} · {new Date(l.loggedAt).toLocaleDateString("en-IN")}</small>
                  </div>
                  <b>{l.litersUsed.toLocaleString("en-IN")} L</b>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
