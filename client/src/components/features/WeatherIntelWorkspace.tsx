import { AlertTriangle, CloudRain, CloudSun, Droplets, RefreshCw, ShieldCheck, ThermometerSun, Wind } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { trpc } from "@/lib/trpc";

export default function WeatherIntelWorkspace({
  lat,
  lng,
  locationName,
}: {
  lat: number;
  lng: number;
  locationName: string;
}) {
  const weatherQuery = trpc.weather.current.useQuery({ lat, lng }, { refetchInterval: 5 * 60 * 1000 });
  const w = weatherQuery.data;

  if (weatherQuery.isLoading) {
    return (
      <div className="bento-card">
        <div className="skeleton-pulse" style={{ height: 220 }} />
      </div>
    );
  }

  if (!w) {
    return (
      <div className="bento-card">
        <p className="muted-note">Weather feed temporarily unavailable. Please retry shortly.</p>
      </div>
    );
  }

  const hourlyData = w.hourly.map((h) => ({
    time: new Date(h.time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    temp: h.temperature,
    rainPct: h.rainProbability,
    rainMm: h.precipitation,
    humidity: h.humidity,
  }));

  const dailyData = w.daily.map((d) => ({
    day: new Date(d.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }),
    tempMax: d.tempMax,
    tempMin: d.tempMin,
    rainMm: d.rainMm,
    rainProb: d.rainProbabilityMax,
    et0Mm: d.et0Mm,
  }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top Banner + Current Readings */}
      <div className="bento-card">
        <div className="card-header">
          <div>
            <h3>Weather Intelligence · {locationName}</h3>
            <small>
              {w.source === "live" ? "Live Open-Meteo Telemetry" : "Saved Offline Forecast"} · Updated{" "}
              {new Date(w.fetchedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </small>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className={`pill-badge ${w.source === "live" ? "" : "is-warn"}`}>
              {w.source === "live" ? "Live Weather API" : "Cached Fallback"}
            </span>
            <button type="button" className="ghost-btn small-btn" onClick={() => void weatherQuery.refetch()}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </div>

        <div className="four-col-grid">
          <div className="metric-box">
            <small><ThermometerSun size={14} /> Current Temperature</small>
            <strong>{w.temperature}°C</strong>
            <small>Air temp</small>
          </div>
          <div className="metric-box">
            <small><CloudRain size={14} /> Rain Probability (Next 48h)</small>
            <strong>{w.rainProbability}%</strong>
            <small>{w.rainExpectedMm48h} mm forecast</small>
          </div>
          <div className="metric-box">
            <small><Droplets size={14} /> Relative Humidity</small>
            <strong>{w.humidity}%</strong>
            <small>Topsoil index: {w.soilMoistureTopPct}%</small>
          </div>
          <div className="metric-box">
            <small><Wind size={14} /> Wind &amp; ET0 Loss</small>
            <strong>{w.windSpeed} km/h</strong>
            <small>ET0 {w.et0DailyMm} mm/day</small>
          </div>
        </div>
      </div>

      {/* Extreme Warnings & Farming Recommendations */}
      <div className="two-col-grid">
        <div className="bento-card" style={{ borderColor: w.alertLevel === "severe" || w.alertLevel === "warning" ? "#EAB308" : undefined }}>
          <div className="card-header">
            <div>
              <h3>Extreme Weather &amp; Risk Warnings</h3>
              <small>Alert Level: {w.alertLevel.toUpperCase()}</small>
            </div>
            <AlertTriangle size={20} color={w.alertLevel === "none" ? "#16A34A" : "#EAB308"} />
          </div>
          {w.extremeWarnings.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
              {w.extremeWarnings.map((warn) => (
                <div key={warn} className="list-row-card" style={{ borderColor: "rgba(234, 179, 8, 0.45)", background: "var(--amber-soft)" }}>
                  <AlertTriangle size={15} color="#B45309" />
                  <span>{warn}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="list-row-card" style={{ background: "var(--green-soft)" }}>
              <ShieldCheck size={16} color="#14532D" />
              <span>No extreme storm, flood, or severe heat alerts detected for your farm coordinates.</span>
            </div>
          )}
        </div>

        <div className="bento-card">
          <div className="card-header">
            <div>
              <h3>Weather-Aware Farming Recommendations</h3>
              <small>Spraying, drip scheduling, and canopy ventilation guidance</small>
            </div>
            <CloudSun size={20} color="#0284C7" />
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {w.farmingRecommendations.map((rec) => (
              <div key={rec} className="list-row-card">
                <ShieldCheck size={15} color="#16A34A" />
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hourly & 7-Day Forecast Charts */}
      <div className="two-col-grid">
        <div className="bento-card">
          <div className="card-header">
            <div>
              <h3>24-Hour Temperature &amp; Rain Chance</h3>
              <small>Optimal spray &amp; drip timing window</small>
            </div>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="temp" name="Temp °C" stroke="#EAB308" strokeWidth={2.5} />
                <Line type="monotone" dataKey="rainPct" name="Rain Prob %" stroke="#0284C7" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bento-card">
          <div className="card-header">
            <div>
              <h3>7-Day Rainfall &amp; Evapotranspiration (mm)</h3>
              <small>Weekly water surplus vs crop water demand</small>
            </div>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="rainMm" name="Rain (mm)" fill="#0284C7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="et0Mm" name="ET0 Need (mm)" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 7-Day Card Strip */}
      <div className="bento-card">
        <div className="card-header">
          <div>
            <h3>Seven-Day Extended Outlook</h3>
            <small>Daily min/max temperature, precipitation &amp; probability</small>
          </div>
        </div>
        <div className="forecast-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 10, border: 0 }}>
          {dailyData.map((d, i) => (
            <div key={d.day} className={`forecast-item ${i === 0 ? "active" : ""}`} style={{ padding: 12, borderRadius: 12, border: "1px solid var(--border)", background: "var(--background)" }}>
              <strong style={{ fontSize: 12 }}>{d.day}</strong>
              {d.rainProb >= 50 ? <CloudRain size={22} /> : <CloudSun size={22} />}
              <strong>{d.tempMax}° / {d.tempMin}°</strong>
              <small>{d.rainProb}% rain · {d.rainMm} mm</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
