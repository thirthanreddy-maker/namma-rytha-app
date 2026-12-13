import { FormEvent, useState } from "react";
import { CheckCircle2, FlaskConical, Leaf, Sprout } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export default function SoilHealthWorkspace({
  plots,
}: {
  plots: Array<{ id: number; name: string; crop: string; soilType: string }>;
}) {
  const [selectedPlotId, setSelectedPlotId] = useState<number>(plots[0]?.id ?? 0);
  const [nitrogen, setNitrogen] = useState("145");
  const [phosphorus, setPhosphorus] = useState("42");
  const [potassium, setPotassium] = useState("195");
  const [ph, setPh] = useState("6.6");
  const [ec, setEc] = useState("0.42");
  const [oc, setOc] = useState("0.65");
  const [labName, setLabName] = useState("KVK Soil Health Lab");
  const [source, setSource] = useState<"lab" | "sensor" | "estimate">("lab");

  const utils = trpc.useUtils();
  const readingsQuery = trpc.soil.readings.useQuery();
  const cropsQuery = trpc.crops.list.useQuery();
  const recsQuery = trpc.crops.recommendations.useQuery();

  const recordMutation = trpc.soil.record.useMutation({
    onSuccess: (row) => {
      toast.success(`Soil test recorded — Health Score: ${row.healthScore}/100`);
      void utils.soil.readings.invalidate();
      void utils.crops.recommendations.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const targetPlotId = selectedPlotId || plots[0]?.id || 0;
  const latest = (readingsQuery.data ?? [])[0] as Record<string, unknown> | undefined;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!targetPlotId) {
      toast.error("Please register a farm plot first.");
      return;
    }
    recordMutation.mutate({
      plotId: targetPlotId,
      nitrogenKgHa: Number(nitrogen) || 0,
      phosphorusKgHa: Number(phosphorus) || 0,
      potassiumKgHa: Number(potassium) || 0,
      ph: Number(ph) || 6.5,
      ec: Number(ec) || undefined,
      organicCarbonPct: Number(oc) || undefined,
      labName: labName.trim() || undefined,
      source,
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="two-col-grid">
        <form className="soft-panel form-stack" onSubmit={handleSubmit}>
          <div className="card-header">
            <div>
              <h3>Log Soil Test / Sensor Nutrient Reading</h3>
              <small>Compute real NPK balance & pH suitability for your plot</small>
            </div>
            <FlaskConical size={20} className="accent-icon" />
          </div>

          <div className="two-col-grid">
            <label className="field-label">
              <span>Plot</span>
              <select value={targetPlotId} onChange={(e) => setSelectedPlotId(Number(e.target.value))}>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.crop})</option>
                ))}
              </select>
            </label>
            <label className="field-label">
              <span>Reading Source</span>
              <select value={source} onChange={(e) => setSource(e.target.value as "lab" | "sensor" | "estimate")}>
                <option value="lab">Certified Soil Lab Card</option>
                <option value="sensor">NPK Field Sensor</option>
                <option value="estimate">Field Estimate</option>
              </select>
            </label>
          </div>

          <div className="three-col-grid">
            <label className="field-label">
              <span>Nitrogen (kg/ha)</span>
              <input type="number" min={0} max={800} value={nitrogen} onChange={(e) => setNitrogen(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Phosphorus (kg/ha)</span>
              <input type="number" min={0} max={400} value={phosphorus} onChange={(e) => setPhosphorus(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Potassium (kg/ha)</span>
              <input type="number" min={0} max={1000} value={potassium} onChange={(e) => setPotassium(e.target.value)} />
            </label>
          </div>

          <div className="three-col-grid">
            <label className="field-label">
              <span>Soil pH</span>
              <input type="number" step="0.1" min={3.5} max={10} value={ph} onChange={(e) => setPh(e.target.value)} />
            </label>
            <label className="field-label">
              <span>EC (dS/m)</span>
              <input type="number" step="0.05" min={0} max={10} value={ec} onChange={(e) => setEc(e.target.value)} />
            </label>
            <label className="field-label">
              <span>Organic Carbon (%)</span>
              <input type="number" step="0.05" min={0} max={5} value={oc} onChange={(e) => setOc(e.target.value)} />
            </label>
          </div>

          <label className="field-label">
            <span>Soil Lab / Note</span>
            <input type="text" value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="KVK Soil Lab" />
          </label>

          <button type="submit" className="primary-btn" disabled={recordMutation.isPending}>
            {recordMutation.isPending ? "Calculating Score..." : "Save Soil Reading & Compute Score"}
          </button>
        </form>

        <section className="soft-panel">
          <div className="card-header">
            <div>
              <h3>Latest Soil Health Assessment</h3>
              <small>{latest ? `Source: ${String(latest.source)} · ${String(latest.labName || "Recorded reading")}` : "Log your first reading to compute live NPK health score"}</small>
            </div>
            <Leaf size={20} className="accent-icon" />
          </div>

          {latest ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="kpi-banner-row">
                <div>
                  <small>Composite Soil Score</small>
                  <strong style={{ fontSize: 32 }}>{String(latest.healthScore)} / 100</strong>
                </div>
                <span className={`pill-badge ${Number(latest.healthScore) >= 75 ? "is-good" : "is-warn"}`}>
                  {Number(latest.healthScore) >= 75 ? "Balanced Fertility" : "Needs Soil Amendment"}
                </span>
              </div>
              <div className="three-col-grid">
                <div className="metric-box"><small>Nitrogen (N)</small><strong>{String(latest.nitrogenKgHa)} kg/ha</strong></div>
                <div className="metric-box"><small>Phosphorus (P)</small><strong>{String(latest.phosphorusKgHa)} kg/ha</strong></div>
                <div className="metric-box"><small>Potassium (K)</small><strong>{String(latest.potassiumKgHa)} kg/ha</strong></div>
              </div>
              <div className="three-col-grid">
                <div className="metric-box"><small>pH Level</small><strong>{String(latest.ph)}</strong></div>
                <div className="metric-box"><small>EC Salinity</small><strong>{String(latest.ec ?? 0.45)} dS/m</strong></div>
                <div className="metric-box"><small>Organic Carbon</small><strong>{String(latest.organicCarbonPct ?? 0.62)}%</strong></div>
              </div>
              <div className="agri-photo-card" style={{ marginTop: 6, flexDirection: "row", alignItems: "center" }}>
                <img src="/images/rice-wheat-field.jpg" alt="Healthy paddy and grain crops in Indian soil" style={{ width: 130, height: 84, objectFit: "cover" }} />
                <div className="agri-photo-card-body">
                  <strong>Fertility Guidance</strong>
                  <small>Compare N, P, K, and pH against your next crop in the catalog below before purchasing fertilizer.</small>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted-note">No saved soil readings yet. Enter NPK and pH values on the left to generate customized fertilizer advice.</p>
          )}
        </section>
      </div>

      <section className="soft-panel">
        <div className="card-header">
          <div>
            <h3>Crop Soil & Climate Suitability Benchmarks</h3>
            <small>Master crop catalog from database comparing moisture, pH, temperature, and benchmark mandi rate</small>
          </div>
          <Sprout size={18} />
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Crop</th>
                <th>Season</th>
                <th>Duration</th>
                <th>Ideal Moisture</th>
                <th>Ideal pH</th>
                <th>Ideal Temp</th>
                <th>Benchmark Yield</th>
              </tr>
            </thead>
            <tbody>
              {(cropsQuery.data ?? []).map((c: Record<string, unknown>) => (
                <tr key={String(c.id)}>
                  <td><strong>{String(c.name)}</strong> {c.kannadaName ? <small>({String(c.kannadaName)})</small> : null}</td>
                  <td>{String(c.season)}</td>
                  <td>{String(c.durationDays)} d</td>
                  <td>{String(c.idealMoistureMin)}–{String(c.idealMoistureMax)}%</td>
                  <td>{String(c.idealPhMin)}–{String(c.idealPhMax)}</td>
                  <td>{String(c.idealTempMin)}–{String(c.idealTempMax)}°C</td>
                  <td>{String(c.baseYieldQPerAcre)} q/ac</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {(recsQuery.data?.length ?? 0) > 0 && (
        <section className="soft-panel">
          <h3>Saved Agronomic Recommendations</h3>
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            {(recsQuery.data ?? []).map((r: Record<string, unknown>) => (
              <div key={String(r.id)} className="list-row-card">
                <CheckCircle2 size={16} />
                <div>
                  <strong>{String(r.title)}</strong>
                  <p style={{ margin: "2px 0 0" }}>{String(r.summary)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
