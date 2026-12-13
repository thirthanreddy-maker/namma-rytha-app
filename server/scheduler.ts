import { and, eq } from "drizzle-orm";
import { cropCycles, iotDevices } from "../drizzle/schema";
import { getDb } from "./db";
import { createNotification } from "./ecosystemStore";
import { getMemoryStore, getPgSql, saveMemoryStore } from "./pgStore";
import { emitRealtimeEvent } from "./realtime";

let jobTimer: NodeJS.Timeout | null = null;
let lastRunAt: string | null = null;
const harvestNotifiedKeys = new Set<string>();

export async function runHealthMonitorTick() {
  lastRunAt = new Date().toISOString();
  const staleCutoff = new Date(Date.now() - 15 * 60 * 1000);
  const harvestWindow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

  try {
    // 1. Check stale hardware IoT devices
    const db = await getDb();
    if (db) {
      const onlineHardware = await db
        .select()
        .from(iotDevices)
        .where(and(eq(iotDevices.status, "online"), eq(iotDevices.isSimulated, false)));
      for (const dev of onlineHardware) {
        if (dev.lastSeenAt && new Date(dev.lastSeenAt) < staleCutoff) {
          await db.update(iotDevices).set({ status: "offline" }).where(eq(iotDevices.id, dev.id));
          await createNotification({
            userId: dev.userId,
            category: "sensor_connectivity",
            severity: "warning",
            title: `Sensor offline: ${dev.deviceName}`,
            message: `${dev.deviceName} has not sent telemetry for over 15 minutes. Check ESP32 Wi-Fi or battery.`,
            actionView: "IoT sensors",
          });
          emitRealtimeEvent(dev.userId, "device:status", { deviceId: dev.id, status: "offline" });
        }
      }
      const activeCycles = await db.select().from(cropCycles).where(eq(cropCycles.status, "active"));
      for (const c of activeCycles) {
        const key = `${c.userId}:${c.id}`;
        if (c.expectedHarvestDate <= harvestWindow && !harvestNotifiedKeys.has(key)) {
          harvestNotifiedKeys.add(key);
          await createNotification({
            userId: c.userId,
            category: "harvest",
            severity: "info",
            title: `Harvest window approaching: ${c.crop}`,
            message: `${c.crop} is expected to reach harvest readiness on ${new Date(c.expectedHarvestDate).toLocaleDateString()}. Review Mandi rates to plan sale.`,
            actionView: "Market rates",
          });
          emitRealtimeEvent(c.userId, "notification:new", { category: "harvest", crop: c.crop });
        }
      }
      return;
    }

    const pg = await getPgSql();
    if (pg) {
      const stale = await pg`
        SELECT id, user_id AS "userId", device_name AS "deviceName"
        FROM rytha_iot_devices
        WHERE status = 'online' AND is_simulated = false AND last_seen_at IS NOT NULL AND last_seen_at < ${staleCutoff}
      `;
      for (const dev of stale) {
        await pg`UPDATE rytha_iot_devices SET status = 'offline', updated_at = NOW() WHERE id = ${dev.id}`;
        await createNotification({
          userId: Number(dev.userId),
          category: "sensor_connectivity",
          severity: "warning",
          title: `Sensor offline: ${dev.deviceName}`,
          message: `${dev.deviceName} stopped reporting over 15 minutes ago.`,
          actionView: "IoT sensors",
        });
        emitRealtimeEvent(Number(dev.userId), "device:status", { deviceId: dev.id, status: "offline" });
      }
      return;
    }

    const store = getMemoryStore();
    let changed = false;
    for (const dev of store.iotDevices) {
      if (!dev.isSimulated && dev.status === "online" && dev.lastSeenAt && new Date(dev.lastSeenAt) < staleCutoff) {
        dev.status = "offline";
        changed = true;
        await createNotification({
          userId: dev.userId,
          category: "sensor_connectivity",
          severity: "warning",
          title: `Sensor offline: ${dev.deviceName}`,
          message: `${dev.deviceName} has not reported telemetry in over 15 minutes.`,
          actionView: "IoT sensors",
        });
        emitRealtimeEvent(dev.userId, "device:status", { deviceId: dev.id, status: "offline" });
      }
    }
    if (changed) saveMemoryStore();
  } catch (err) {
    console.warn("[Scheduler] Health tick skipped:", err);
  }
}

export function startBackgroundJobs() {
  if (jobTimer || process.env.NODE_ENV === "test") return;
  jobTimer = setInterval(() => {
    void runHealthMonitorTick();
  }, 5 * 60 * 1000);
  jobTimer.unref?.();
}

export function stopBackgroundJobs() {
  if (jobTimer) {
    clearInterval(jobTimer);
    jobTimer = null;
  }
}

export function getSchedulerStatus() {
  return {
    active: Boolean(jobTimer),
    lastRunAt,
    intervalMinutes: 5,
  };
}
