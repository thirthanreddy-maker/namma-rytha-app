import { FormEvent, useState } from "react";
import { Activity, Cpu, Flag, Server, ShieldAlert, Sprout, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export default function AdminConsoleWorkspace() {
  const [replyByReviewId, setReplyByReviewId] = useState<Record<number, string>>({});
  const [cropName, setCropName] = useState("");
  const [cropKannada, setCropKannada] = useState("");
  const [cropSeason, setCropSeason] = useState("Kharif / Rabi");
  const [cropPrice, setCropPrice] = useState("2800");

  const utils = trpc.useUtils();
  const summaryQuery = trpc.admin.summary.useQuery();
  const usersQuery = trpc.admin.users.useQuery();
  const devicesQuery = trpc.admin.devices.useQuery();
  const reportsQuery = trpc.admin.reports.useQuery();
  const reviewsQuery = trpc.admin.reviews.useQuery();
  const healthQuery = trpc.admin.systemHealth.useQuery();
  const logsQuery = trpc.admin.auditLogs.useQuery();
  const cropsQuery = trpc.crops.list.useQuery();

  const toggleUserStatus = trpc.admin.setUserStatus.useMutation({
    onSuccess: () => {
      toast.success("Farmer account status updated.");
      void utils.admin.users.invalidate();
      void utils.admin.auditLogs.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const moderateMutation = trpc.admin.moderateReport.useMutation({
    onSuccess: () => {
      toast.success("Report resolved.");
      void utils.admin.reports.invalidate();
      void utils.community.feed.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const replyMutation = trpc.admin.replyReview.useMutation({
    onSuccess: () => {
      toast.success("Agronomist reply sent and farmer notified.");
      void utils.admin.reviews.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const createCropMutation = trpc.crops.create.useMutation({
    onSuccess: () => {
      toast.success("Crop added to master catalog.");
      setCropName("");
      setCropKannada("");
      void utils.crops.list.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleAddCrop = (e: FormEvent) => {
    e.preventDefault();
    if (!cropName.trim()) return;
    createCropMutation.mutate({
      name: cropName.trim(),
      kannadaName: cropKannada.trim() || undefined,
      season: cropSeason,
      durationDays: 110,
      idealMoistureMin: 38,
      idealMoistureMax: 72,
      idealPhMin: 6.0,
      idealPhMax: 7.2,
      idealTempMin: 18,
      idealTempMax: 33,
      waterNeedMm: 450,
      baseYieldQPerAcre: 24,
      benchmarkPricePerQ: Number(cropPrice) || 2600,
    });
  };

  const health = healthQuery.data;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="four-col-grid">
        <div className="metric-box">
          <small><Users size={13} /> Registered Farmers</small>
          <strong>{summaryQuery.data?.users ?? 0}</strong>
        </div>
        <div className="metric-box">
          <small><Sprout size={13} /> Active Plots</small>
          <strong>{summaryQuery.data?.plots ?? 0}</strong>
        </div>
        <div className="metric-box">
          <small><Cpu size={13} /> IoT Devices</small>
          <strong>{devicesQuery.data?.length ?? 0}</strong>
        </div>
        <div className="metric-box">
          <small><ShieldAlert size={13} /> Pending Crop Reviews</small>
          <strong>{summaryQuery.data?.reviewRequests ?? 0}</strong>
        </div>
      </div>

      {health && (
        <section className="soft-panel">
          <div className="card-header">
            <div>
              <h3>Platform Infrastructure & API Integration Status</h3>
              <small>Database: {health.databaseBackend} · Live WebSocket/SSE clients: {health.realtime.totalConnected}</small>
            </div>
            <Server size={18} />
          </div>
          <div className="three-col-grid">
            <div className="list-row-card"><strong>Vision / LLM AI:</strong> {health.integrations.llmConfigured ? "Configured (Live)" : "Local Fallback Mode"}</div>
            <div className="list-row-card"><strong>Weather Feed:</strong> {health.integrations.weatherApi}</div>
            <div className="list-row-card"><strong>Market Data:</strong> {health.integrations.cedaMarketConfigured ? "CEDA Live" : health.integrations.dataGovMarketConfigured ? "data.gov.in Live" : "Benchmark Mode"}</div>
            <div className="list-row-card"><strong>SMS / WhatsApp:</strong> {health.integrations.twilioSmsConfigured ? "Twilio Active" : "Console Preview"}</div>
            <div className="list-row-card"><strong>Scheduler Jobs:</strong> {health.scheduler.active ? "Running (5m interval)" : "Idle"}</div>
            <div className="list-row-card"><strong>Sentinel Satellite:</strong> {health.integrations.sentinelConfigured ? "Configured" : "Modeled Estimate"}</div>
          </div>
        </section>
      )}

      <div className="two-col-grid">
        <section className="soft-panel">
          <h3>Manage Farmer Accounts</h3>
          <div className="table-scroll" style={{ marginTop: 10 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Farmer</th>
                  <th>Location</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(usersQuery.data ?? []).map((u: Record<string, unknown>) => {
                  const uid = Number(u.id);
                  const active = u.isActive !== false;
                  return (
                    <tr key={uid}>
                      <td><strong>{String(u.name || "Farmer")}</strong><br /><small>{String(u.email || u.openId)}</small></td>
                      <td>{String(u.farmLocation || "-")}</td>
                      <td><span className="micro-tag">{String(u.role)}</span></td>
                      <td>{active ? "Active" : "Suspended"}</td>
                      <td>
                        <button
                          type="button"
                          className="ghost-btn small-btn"
                          onClick={() => toggleUserStatus.mutate({ userId: uid, isActive: !active })}
                        >
                          {active ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="soft-panel">
          <h3>IoT Fleet Health Monitor</h3>
          <div className="table-scroll" style={{ marginTop: 10 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>Type</th>
                  <th>Battery</th>
                  <th>Mode</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(devicesQuery.data ?? []).map((d: Record<string, unknown>) => (
                  <tr key={String(d.id)}>
                    <td><strong>{String(d.deviceName)}</strong></td>
                    <td>{String(d.deviceType)}</td>
                    <td>{String(d.batteryLevel)}%</td>
                    <td>{d.isSimulated ? "Simulated" : "Hardware"}</td>
                    <td><span className={`pill-badge ${d.status === "online" ? "is-good" : "is-warn"}`}>{String(d.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="two-col-grid">
        <section className="soft-panel">
          <h3>Agronomist Crop Review Queue</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
            {(reviewsQuery.data ?? []).length === 0 ? (
              <p className="muted-note">No pending farmer review requests.</p>
            ) : (
              (reviewsQuery.data ?? []).map((r: Record<string, unknown>) => {
                const rid = Number(r.id);
                return (
                  <div key={rid} className="list-row-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{String(r.crop)} · {String(r.aiCondition || "Diagnostic Escalation")}</strong>
                      <span className="micro-tag">{String(r.status)}</span>
                    </div>
                    <small>{String(r.farmerNote || "No additional farmer note")}</small>
                    {r.agronomistReply ? (
                      <p style={{ margin: "6px 0 0", color: "var(--primary)" }}>Reply: {String(r.agronomistReply)}</p>
                    ) : (
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <input
                          type="text"
                          style={{ flex: 1 }}
                          placeholder="Write agronomist guidance..."
                          value={replyByReviewId[rid] ?? ""}
                          onChange={(e) => setReplyByReviewId((p) => ({ ...p, [rid]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="primary-btn small-btn"
                          onClick={() => replyMutation.mutate({ reviewId: rid, reply: replyByReviewId[rid] || "Please inspect lower leaves and isolate infected foliage." })}
                        >
                          Send Reply
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="soft-panel">
          <h3><Flag size={16} /> Community Moderation Reports</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
            {(reportsQuery.data ?? []).length === 0 ? (
              <p className="muted-note">No reported community posts.</p>
            ) : (
              (reportsQuery.data ?? []).map((rep: Record<string, unknown>) => {
                const repId = Number(rep.id);
                return (
                  <div key={repId} className="list-row-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>Post #{String(rep.postId)} · {String(rep.reason)}</strong>
                      <span className="micro-tag">{String(rep.status)}</span>
                    </div>
                    <small>{String(rep.postCaption || "")}</small>
                    {rep.status === "pending" && (
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button type="button" className="ghost-btn small-btn" onClick={() => moderateMutation.mutate({ reportId: repId, action: "dismissed" })}>Dismiss Report</button>
                        <button type="button" className="primary-btn small-btn" onClick={() => moderateMutation.mutate({ reportId: repId, action: "removed" })}>Remove Post</button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <div className="two-col-grid">
        <form className="soft-panel form-stack" onSubmit={handleAddCrop}>
          <h3>Add Crop to Master Catalog ({cropsQuery.data?.length ?? 0} total)</h3>
          <div className="two-col-grid">
            <input type="text" placeholder="Crop name (e.g. Turmeric)" value={cropName} onChange={(e) => setCropName(e.target.value)} required />
            <input type="text" placeholder="Kannada name (optional)" value={cropKannada} onChange={(e) => setCropKannada(e.target.value)} />
          </div>
          <div className="two-col-grid">
            <input type="text" placeholder="Season" value={cropSeason} onChange={(e) => setCropSeason(e.target.value)} />
            <input type="number" placeholder="Benchmark ₹/q" value={cropPrice} onChange={(e) => setCropPrice(e.target.value)} />
          </div>
          <button type="submit" className="primary-btn small-btn" disabled={createCropMutation.isPending}>Add Crop</button>
        </form>

        <section className="soft-panel">
          <h3><Activity size={16} /> Security & Activity Audit Log</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 220, overflowY: "auto", marginTop: 8 }}>
            {(logsQuery.data ?? []).slice(0, 20).map((log: Record<string, unknown>) => (
              <div key={String(log.id)} className="list-row-card" style={{ justifyContent: "space-between" }}>
                <span><strong>{String(log.action)}</strong> ({String(log.resourceType)} #{String(log.resourceId ?? "-")})</span>
                <span className="micro-tag">{String(log.status)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
