import { FormEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  BatteryMedium,
  Check,
  CircleAlert,
  Copy,
  Cpu,
  Droplets,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  ThermometerSun,
  Waves,
} from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MapView } from "@/components/Map";
import { formatDateTime } from "@/i18n";
import { trpc } from "@/lib/trpc";

type Props = { onToast: (msg: string) => void; lat?: number; lng?: number };

type Reading = {
  id: number;
  plotId: number;
  deviceId?: number | null;
  moisture: number;
  temperature: number;
  humidity: number;
  waterLevel?: number | null;
  battery: number;
  source: string;
  recordedAt: string | Date;
};

type Anomaly = {
  id: number;
  plotId: number;
  anomalyType: string;
  severity: string;
  description: string;
  resolved: boolean;
  detectedAt: string | Date;
};

export default function SensorDashboard({ onToast, lat = 13.135, lng = 78.132 }: Props) {
  const { t, i18n } = useTranslation(["irrigation", "common"]);
  const [timeframe, setTimeframe] = useState<"24h" | "7d" | "30d">("7d");
  const [selectedPlotId, setSelectedPlotId] = useState<number>(0);
  const [newDeviceName, setNewDeviceName] = useState("");
  const [newDeviceType, setNewDeviceType] = useState<"esp32" | "soil_moisture" | "temp_humidity" | "water_level" | "pump_relay">("esp32");
  const [newDeviceSimulated, setNewDeviceSimulated] = useState(false);

  const plotsQuery = trpc.farm.plots.list.useQuery();
  const devicesQuery = trpc.iot.devices.useQuery();
  const readingsQuery = trpc.sensors.readings.useQuery(undefined, { refetchInterval: 30_000 });
  const historyQuery = trpc.iot.history.useQuery({
    ...(selectedPlotId ? { plotId: selectedPlotId } : {}),
    timeframe,
  });
  const anomalyQuery = trpc.anomaly.list.useQuery(undefined, { refetchOnWindowFocus: false });

  const utils = trpc.useUtils();

  const resolveAnomalyMut = trpc.anomaly.resolve.useMutation({
    onSuccess: () => {
      void anomalyQuery.refetch();
      onToast(t("common:done"));
    },
    onError: (e) => onToast(e.message),
  });

  const registerDeviceMut = trpc.iot.registerDevice.useMutation({
    onSuccess: () => {
      setNewDeviceName("");
      void utils.iot.devices.invalidate();
      onToast("IoT sensor device registered with unique token.");
    },
    onError: (e) => onToast(e.message),
  });

  const rotateTokenMut = trpc.iot.rotateToken.useMutation({
    onSuccess: () => {
      void utils.iot.devices.invalidate();
      onToast("Device token rotated.");
    },
    onError: (e) => onToast(e.message),
  });

  const simulateMut = trpc.iot.simulate.useMutation({
    onSuccess: () => {
      void utils.sensors.readings.invalidate();
      void utils.iot.history.invalidate();
      void utils.iot.devices.invalidate();
      onToast("Simulated reading ingested (explicitly tagged as SIMULATED).");
    },
    onError: (e) => onToast(e.message),
  });

  const plots = plotsQuery.data ?? [];
  const devices = (devicesQuery.data ?? []) as Array<Record<string, unknown>>;
  const readings: Reading[] = (readingsQuery.data ?? []) as Reading[];
  const anomalies: Anomaly[] = (anomalyQuery.data ?? []) as Anomaly[];
  const unresolvedAnomalies = anomalies.filter((a) => !a.resolved);
  const activePlotId = selectedPlotId || plots[0]?.id || 1;
  const activeDeviceId = devices.find((d) => Number(d.plotId) === activePlotId)?.id;

  const chartData = ((historyQuery.data ?? []) as Reading[]).map((r) => ({
    time: new Date(r.recordedAt).toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
    moisture: r.moisture,
    temperature: r.temperature,
    humidity: r.humidity,
    waterLevel: r.waterLevel ?? null,
    source: r.source,
  }));

  const mapPlots = useMemo(
    () =>
      plots.map((p) => {
        const latest = readings.find((r) => r.plotId === p.id);
        return {
          id: p.id,
          name: p.name,
          crop: p.crop,
          growthStage: p.growthStage,
          areaAcres: Number(p.areaAcres || 1),
          latitude: p.latitude,
          longitude: p.longitude,
          boundaryGeoJson: p.boundaryGeoJson,
          moisturePct: latest?.moisture ?? null,
          sensorSource: latest ? (latest.source === "sensor" ? "Hardware Sensor" : "Simulated") : "Offline",
        };
      }),
    [plots, readings],
  );

  const getReadingStatus = (r: Reading) => {
    if (r.battery <= 20 || r.moisture < 28 || r.moisture > 85) return { cls: "status-red", dot: "red", label: "Attention Required" };
    if (r.moisture < 38 || r.battery <= 40) return { cls: "status-yellow", dot: "yellow", label: "Monitor" };
    return { cls: "status-green", dot: "green", label: "Healthy" };
  };

  const handleRegisterDevice = (e: FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim() || !activePlotId) return;
    registerDeviceMut.mutate({
      plotId: activePlotId,
      deviceName: newDeviceName.trim(),
      deviceType: newDeviceType,
      isSimulated: newDeviceSimulated,
    });
  };

  return (
    <div className="sensor-dashboard" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {unresolvedAnomalies.length > 0 && (
        <div className="anomaly-alerts">
          <span className="eyebrow"><CircleAlert size={13} /> {t("irrigation:iot.activeAnomalies")}</span>
          {unresolvedAnomalies.map((a) => (
            <div key={a.id} className={`anomaly-alert-card ${a.severity}`}>
              <div className="anomaly-info">
                <strong>{a.anomalyType.replace(/_/g, " ").toUpperCase()}</strong>
                <p>{a.description}</p>
                <small>{formatDateTime(a.detectedAt, i18n.language)}</small>
              </div>
              <button className="secondary-button" disabled={resolveAnomalyMut.isPending} onClick={() => resolveAnomalyMut.mutate({ id: a.id })}>
                <Check size={13} /> {t("irrigation:iot.resolve")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Visual Hardware Overview + Live Sensor Map */}
      <div className="two-col-grid">
        <div className="bento-card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <img
            src="/images/iot-sensor-node.jpg"
            alt="Weatherproof solar ESP32 agricultural field sensor installed in plot"
            style={{ width: "100%", height: 185, objectFit: "cover", display: "block" }}
          />
          <div style={{ padding: 18 }}>
            <span className="micro-tag">ESP32 HARDWARE &amp; MQTT / HTTP GATEWAY</span>
            <h3 style={{ marginTop: 8 }}>Register Field Sensor Node</h3>
            <p style={{ fontSize: 12, color: "var(--muted-foreground)", margin: "4px 0 12px" }}>
              Issue a unique token per ESP32, soil probe, or tank level sensor. Data ingested with real hardware tokens appears as <strong>Live Hardware</strong>.
            </p>
            <form onSubmit={handleRegisterDevice} className="inline-form-grid">
              <select value={activePlotId} onChange={(e) => setSelectedPlotId(Number(e.target.value))}>
                {plots.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.crop})</option>)}
              </select>
              <input type="text" placeholder="Node name (e.g. ESP32 Drip #1)" value={newDeviceName} onChange={(e) => setNewDeviceName(e.target.value)} required />
              <select value={newDeviceType} onChange={(e) => setNewDeviceType(e.target.value as typeof newDeviceType)}>
                <option value="esp32">ESP32 Gateway</option>
                <option value="soil_moisture">Soil Moisture Probe</option>
                <option value="temp_humidity">DHT22 Temp + Humidity</option>
                <option value="water_level">Tank Water Level</option>
                <option value="pump_relay">Pump Relay</option>
              </select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={newDeviceSimulated} onChange={(e) => setNewDeviceSimulated(e.target.checked)} />
                Simulator node
              </label>
              <button type="submit" className="primary-btn small-btn" disabled={registerDeviceMut.isPending}>
                <Plus size={14} /> Register Node
              </button>
            </form>
          </div>
        </div>

        <div className="bento-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <h3>Live Farm Sensor Map</h3>
              <small>Sensor positions &amp; field boundaries across registered plots</small>
            </div>
            <span className="pill-badge">{devices.filter((d) => d.status === "online").length} Online</span>
          </div>
          <div style={{ flex: 1, minHeight: 260 }}>
            <MapView initialCenter={{ lat, lng }} initialZoom={14} plots={mapPlots} />
          </div>
        </div>
      </div>

      {/* Connected Hardware Nodes & Tokens */}
      <div className="bento-card">
        <div className="card-header">
          <div>
            <h3>Registered IoT Devices ({devices.length})</h3>
            <small>Green: Online · Yellow: Maintenance · Red: Offline / Disconnected</small>
          </div>
          <Cpu size={18} color="#14532D" />
        </div>
        <div className="sensor-grid">
          {devices.map((dev) => {
            const token = String(dev.deviceToken || "");
            const status = String(dev.status || "offline");
            const dotCls = status === "online" ? "green" : status === "maintenance" ? "yellow" : "red";
            const cardCls = status === "online" ? "status-green" : status === "maintenance" ? "status-yellow" : "status-red";
            return (
              <div key={String(dev.id)} className={`sensor-card ${cardCls}`}>
                <div className="sensor-card-top">
                  <div>
                    <span className={`sensor-dot ${dotCls}`} />
                    <strong>{String(dev.deviceName)}</strong>
                  </div>
                  <span className={`sensor-source-badge ${dev.isSimulated ? "simulated" : "hardware"}`}>
                    {dev.isSimulated ? "Simulated Node" : "Hardware Sensor"}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                  <span>Plot #{String(dev.plotId)} · {String(dev.deviceType)}</span>
                  <strong>Battery {String(dev.batteryLevel)}% · {status.toUpperCase()}</strong>
                </div>
                <small className="muted-note">
                  Last seen: {dev.lastSeenAt ? formatDateTime(String(dev.lastSeenAt), i18n.language) : "Awaiting first transmission"}
                </small>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <code style={{ flex: 1, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {token.slice(0, 18)}••••{token.slice(-4)}
                  </code>
                  <button
                    type="button"
                    className="ghost-btn small-btn"
                    onClick={() => {
                      void navigator.clipboard?.writeText(token);
                      onToast("Device token copied. Send via x-iot-device-token header.");
                    }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                  <button type="button" className="ghost-btn small-btn" onClick={() => rotateTokenMut.mutate({ deviceId: Number(dev.id) })}>
                    <KeyRound size={12} /> Rotate
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Large Live Telemetry Sensor Cards */}
      <div className="bento-card">
        <div className="card-header">
          <div>
            <h3>Live Field Readings Feed</h3>
            <small>Color-coded sensor telemetry with units, status indicators &amp; hardware/simulator separation</small>
          </div>
          <button className="icon-button" onClick={() => void utils.sensors.readings.invalidate()} aria-label={t("common:refresh")}>
            <RefreshCw size={17} />
          </button>
        </div>

        {readingsQuery.isLoading ? (
          <div className="skeleton-pulse" style={{ height: 140 }} />
        ) : readings.length === 0 ? (
          <div className="feature-empty">
            <Radio size={24} />
            <strong>{t("irrigation:iot.emptyTitle")}</strong>
            <span>{t("irrigation:iot.emptyDesc")}</span>
          </div>
        ) : (
          <div className="sensor-grid">
            {readings.slice(0, 6).map((r) => {
              const st = getReadingStatus(r);
              const plotName = plots.find((p) => p.id === r.plotId)?.name ?? `Plot #${r.plotId}`;
              return (
                <div key={r.id} className={`sensor-card ${st.cls}`}>
                  <div className="sensor-card-top">
                    <div>
                      <span className={`sensor-dot ${st.dot}`} />
                      <strong>{plotName}</strong>
                    </div>
                    <span className={`sensor-source-badge ${r.source === "sensor" ? "hardware" : "simulated"}`}>
                      {r.source === "sensor" ? "HARDWARE LIVE" : "SIMULATED DATA"}
                    </span>
                  </div>
                  <div className="sensor-readings-row">
                    <div className="sensor-reading-item">
                      <Droplets size={17} color="#0284C7" />
                      <div><strong style={{ fontSize: 16 }}>{r.moisture}%</strong><small>Soil Moisture</small></div>
                    </div>
                    <div className="sensor-reading-item">
                      <ThermometerSun size={17} color="#EAB308" />
                      <div><strong style={{ fontSize: 16 }}>{r.temperature}°C</strong><small>Temperature</small></div>
                    </div>
                    <div className="sensor-reading-item">
                      <Activity size={17} color="#16A34A" />
                      <div><strong style={{ fontSize: 16 }}>{r.humidity}% RH</strong><small>Humidity</small></div>
                    </div>
                    <div className="sensor-reading-item">
                      {r.waterLevel !== null && r.waterLevel !== undefined ? <Waves size={17} color="#0284C7" /> : <BatteryMedium size={17} color="#14532D" />}
                      <div>
                        <strong style={{ fontSize: 16 }}>{r.waterLevel !== null && r.waterLevel !== undefined ? `${r.waterLevel}%` : `${r.battery}%`}</strong>
                        <small>{r.waterLevel !== null && r.waterLevel !== undefined ? `Tank · Bat ${r.battery}%` : "Battery"}</small>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted-foreground)" }}>
                    <span>Status: <strong>{st.label}</strong></span>
                    <span>{formatDateTime(r.recordedAt, i18n.language)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Real DB-Backed Historical Chart */}
      <div className="bento-card">
        <div className="card-header">
          <div>
            <h3>Historical Sensor Trends</h3>
            <small>Database-recorded moisture, temperature, and humidity history</small>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["24h", "7d", "30d"] as const).map((tf) => (
              <button key={tf} type="button" className={timeframe === tf ? "pill-active" : "pill-soft"} onClick={() => setTimeframe(tf)}>
                {tf}
              </button>
            ))}
          </div>
        </div>
        {chartData.length > 0 ? (
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="moisture" name="Soil Moisture %" stroke="#16A34A" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="temperature" name="Temperature °C" stroke="#EAB308" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="humidity" name="Humidity % RH" stroke="#0284C7" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="muted-note">No sensor history found for this window. Send hardware data to POST /api/iot/ingest or run a simulated test reading below.</p>
        )}
      </div>

      {/* Clearly Marked Development Simulator */}
      <div className="bento-card" style={{ borderColor: "rgba(234, 179, 8, 0.35)" }}>
        <div className="card-header">
          <div>
            <h3>IoT Development Simulator</h3>
            <small>Generates clearly marked SIMULATED readings for testing alerts and charts without hardware</small>
          </div>
          <span className="pill-badge is-warn">Simulator Mode Only</span>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select value={activePlotId} onChange={(e) => setSelectedPlotId(Number(e.target.value))} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border)" }}>
            {plots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button
            className="primary-btn"
            disabled={simulateMut.isPending}
            onClick={() =>
              simulateMut.mutate({
                plotId: activePlotId,
                ...(activeDeviceId ? { deviceId: Number(activeDeviceId) } : {}),
                moisture: Math.floor(Math.random() * 45 + 24),
                temperature: Math.floor(Math.random() * 14 + 21),
                humidity: Math.floor(Math.random() * 30 + 50),
                waterLevel: Math.floor(Math.random() * 40 + 55),
                battery: Math.floor(Math.random() * 35 + 65),
              })
            }
          >
            {simulateMut.isPending ? <><RefreshCw size={14} className="spin" /> Streaming...</> : <><Radio size={14} /> Send Simulated Sensor Packet</>}
          </button>
        </div>
      </div>
    </div>
  );
}
