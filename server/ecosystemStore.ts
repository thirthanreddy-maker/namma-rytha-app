import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  agronomistReviewRequests,
  aiConversations,
  aiMessages,
  auditLogs,
  communityPosts,
  communityReports,
  cropRecommendations,
  crops,
  farmerFollows,
  farmerProfiles,
  farms,
  iotDevices,
  irrigationHistory,
  irrigationSchedules,
  marketPrices,
  notifications,
  plots,
  sensorReadings,
  soilReadings,
  users,
  weatherData,
} from "../drizzle/schema";
import { getDb, getOwnedPlot, getLatestSensorReadingForPlot } from "./db";
import { getMemoryStore, getPgSql, logWaterUsage, saveMemoryStore } from "./pgStore";

/* ───────────────────── 1. FARMER PROFILES ───────────────────── */
export async function getFarmerProfile(userId: number) {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(farmerProfiles).where(eq(farmerProfiles.userId, userId)).limit(1);
    return rows[0] ?? null;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      SELECT id, user_id AS "userId", district, state, primary_soil_type AS "primarySoilType",
             irrigation_source AS "irrigationSource", total_acres::float AS "totalAcres",
             farming_experience_years AS "farmingExperienceYears", preferred_crops AS "preferredCrops",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM rytha_farmer_profiles WHERE user_id = ${userId} LIMIT 1
    `;
    return rows[0] ?? null;
  }
  return getMemoryStore().farmerProfiles.find((p) => p.userId === userId) ?? null;
}

export async function upsertFarmerProfile(
  userId: number,
  input: {
    district?: string | null;
    state?: string | null;
    primarySoilType?: string;
    irrigationSource?: string;
    totalAcres?: number;
    farmingExperienceYears?: number;
    preferredCrops?: string | null;
  },
) {
  const db = await getDb();
  if (db) {
    const existing = await db.select().from(farmerProfiles).where(eq(farmerProfiles.userId, userId)).limit(1);
    if (existing[0]) {
      await db.update(farmerProfiles).set(input).where(eq(farmerProfiles.userId, userId));
    } else {
      await db.insert(farmerProfiles).values({ userId, ...input });
    }
    const rows = await db.select().from(farmerProfiles).where(eq(farmerProfiles.userId, userId)).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_farmer_profiles (user_id, district, state, primary_soil_type, irrigation_source, total_acres, farming_experience_years, preferred_crops)
      VALUES (${userId}, ${input.district ?? null}, ${input.state ?? "Karnataka"}, ${input.primarySoilType ?? "Red loam"}, ${input.irrigationSource ?? "Drip + Borewell"}, ${input.totalAcres ?? 0}, ${input.farmingExperienceYears ?? 5}, ${input.preferredCrops ?? null})
      ON CONFLICT (user_id) DO UPDATE SET
        district = COALESCE(EXCLUDED.district, rytha_farmer_profiles.district),
        state = COALESCE(EXCLUDED.state, rytha_farmer_profiles.state),
        primary_soil_type = COALESCE(EXCLUDED.primary_soil_type, rytha_farmer_profiles.primary_soil_type),
        irrigation_source = COALESCE(EXCLUDED.irrigation_source, rytha_farmer_profiles.irrigation_source),
        total_acres = COALESCE(EXCLUDED.total_acres, rytha_farmer_profiles.total_acres),
        farming_experience_years = COALESCE(EXCLUDED.farming_experience_years, rytha_farmer_profiles.farming_experience_years),
        preferred_crops = COALESCE(EXCLUDED.preferred_crops, rytha_farmer_profiles.preferred_crops),
        updated_at = NOW()
      RETURNING id, user_id AS "userId", district, state, primary_soil_type AS "primarySoilType",
                irrigation_source AS "irrigationSource", total_acres::float AS "totalAcres",
                farming_experience_years AS "farmingExperienceYears", preferred_crops AS "preferredCrops",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const existing = store.farmerProfiles.find((p) => p.userId === userId);
  const now = new Date().toISOString();
  if (existing) {
    Object.assign(existing, input, { updatedAt: now });
    saveMemoryStore();
    return existing;
  }
  const created = {
    id: ++store.nextId,
    userId,
    district: input.district ?? null,
    state: input.state ?? "Karnataka",
    primarySoilType: input.primarySoilType ?? "Red loam",
    irrigationSource: input.irrigationSource ?? "Drip + Borewell",
    totalAcres: input.totalAcres ?? 1,
    farmingExperienceYears: input.farmingExperienceYears ?? 5,
    preferredCrops: input.preferredCrops ?? null,
    createdAt: now,
    updatedAt: now,
  };
  store.farmerProfiles.push(created);
  saveMemoryStore();
  return created;
}

/* ───────────────────── 2. FARMS REGISTRY ───────────────────── */
export async function listUserFarms(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(farms).where(eq(farms.userId, userId)).orderBy(desc(farms.updatedAt));
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, user_id AS "userId", name, location, district, state, latitude, longitude,
             total_acres::float AS "totalAcres", soil_type AS "soilType", water_source AS "waterSource",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM rytha_farms WHERE user_id = ${userId} ORDER BY updated_at DESC
    `;
  }
  return getMemoryStore().farms.filter((f) => f.userId === userId);
}

export async function createUserFarm(
  userId: number,
  input: {
    name: string;
    location: string;
    district?: string | null;
    state?: string | null;
    latitude?: string | null;
    longitude?: string | null;
    totalAcres?: number;
    soilType?: string;
    waterSource?: string;
  },
) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(farms).values({ userId, ...input });
    const rows = await db.select().from(farms).where(and(eq(farms.id, Number(res[0].insertId)), eq(farms.userId, userId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_farms (user_id, name, location, district, state, latitude, longitude, total_acres, soil_type, water_source)
      VALUES (${userId}, ${input.name}, ${input.location}, ${input.district ?? null}, ${input.state ?? "Karnataka"}, ${input.latitude ?? null}, ${input.longitude ?? null}, ${input.totalAcres ?? 1}, ${input.soilType ?? "Red loam"}, ${input.waterSource ?? "Drip / Borewell"})
      RETURNING id, user_id AS "userId", name, location, district, state, latitude, longitude,
                total_acres::float AS "totalAcres", soil_type AS "soilType", water_source AS "waterSource",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  const created = {
    id: ++store.nextId,
    userId,
    name: input.name,
    location: input.location,
    district: input.district ?? null,
    state: input.state ?? "Karnataka",
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    totalAcres: input.totalAcres ?? 1,
    soilType: input.soilType ?? "Red loam",
    waterSource: input.waterSource ?? "Drip / Borewell",
    createdAt: now,
    updatedAt: now,
  };
  store.farms.unshift(created);
  saveMemoryStore();
  return created;
}

export async function deleteUserFarm(userId: number, farmId: number) {
  const db = await getDb();
  if (db) {
    const res = await db.delete(farms).where(and(eq(farms.id, farmId), eq(farms.userId, userId)));
    return Number(res[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`DELETE FROM rytha_farms WHERE id = ${farmId} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const store = getMemoryStore();
  const before = store.farms.length;
  store.farms = store.farms.filter((f) => !(f.id === farmId && f.userId === userId));
  saveMemoryStore();
  return store.farms.length < before;
}

/* ───────────────────── 3. CROPS CATALOG ───────────────────── */
export async function listCropsCatalog() {
  const db = await getDb();
  if (db) return db.select().from(crops).orderBy(crops.name);
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, name, kannada_name AS "kannadaName", hindi_name AS "hindiName", season,
             duration_days AS "durationDays", ideal_moisture_min AS "idealMoistureMin",
             ideal_moisture_max AS "idealMoistureMax", ideal_ph_min::float AS "idealPhMin",
             ideal_ph_max::float AS "idealPhMax", ideal_temp_min AS "idealTempMin",
             ideal_temp_max AS "idealTempMax", water_need_mm AS "waterNeedMm",
             base_yield_q_per_acre::float AS "baseYieldQPerAcre",
             benchmark_price_per_q AS "benchmarkPricePerQ", is_active AS "isActive",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM rytha_crops ORDER BY name ASC
    `;
  }
  return getMemoryStore().crops;
}

export async function createCropCatalogItem(input: {
  name: string;
  kannadaName?: string | null;
  hindiName?: string | null;
  season: string;
  durationDays: number;
  idealMoistureMin: number;
  idealMoistureMax: number;
  idealPhMin: number;
  idealPhMax: number;
  idealTempMin: number;
  idealTempMax: number;
  waterNeedMm: number;
  baseYieldQPerAcre: number;
  benchmarkPricePerQ: number;
}) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(crops).values(input);
    const rows = await db.select().from(crops).where(eq(crops.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_crops (name, kannada_name, hindi_name, season, duration_days, ideal_moisture_min, ideal_moisture_max, ideal_ph_min, ideal_ph_max, ideal_temp_min, ideal_temp_max, water_need_mm, base_yield_q_per_acre, benchmark_price_per_q)
      VALUES (${input.name}, ${input.kannadaName ?? null}, ${input.hindiName ?? null}, ${input.season}, ${input.durationDays}, ${input.idealMoistureMin}, ${input.idealMoistureMax}, ${input.idealPhMin}, ${input.idealPhMax}, ${input.idealTempMin}, ${input.idealTempMax}, ${input.waterNeedMm}, ${input.baseYieldQPerAcre}, ${input.benchmarkPricePerQ})
      ON CONFLICT (name) DO UPDATE SET
        season = EXCLUDED.season,
        duration_days = EXCLUDED.duration_days,
        ideal_moisture_min = EXCLUDED.ideal_moisture_min,
        ideal_moisture_max = EXCLUDED.ideal_moisture_max,
        benchmark_price_per_q = EXCLUDED.benchmark_price_per_q,
        updated_at = NOW()
      RETURNING id, name, kannada_name AS "kannadaName", hindi_name AS "hindiName", season,
                duration_days AS "durationDays", ideal_moisture_min AS "idealMoistureMin",
                ideal_moisture_max AS "idealMoistureMax", ideal_ph_min::float AS "idealPhMin",
                ideal_ph_max::float AS "idealPhMax", ideal_temp_min AS "idealTempMin",
                ideal_temp_max AS "idealTempMax", water_need_mm AS "waterNeedMm",
                base_yield_q_per_acre::float AS "baseYieldQPerAcre",
                benchmark_price_per_q AS "benchmarkPricePerQ", is_active AS "isActive"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  const row = {
    id: ++store.nextId,
    name: input.name,
    kannadaName: input.kannadaName ?? null,
    hindiName: input.hindiName ?? null,
    season: input.season,
    durationDays: input.durationDays,
    idealMoistureMin: input.idealMoistureMin,
    idealMoistureMax: input.idealMoistureMax,
    idealPhMin: input.idealPhMin,
    idealPhMax: input.idealPhMax,
    idealTempMin: input.idealTempMin,
    idealTempMax: input.idealTempMax,
    waterNeedMm: input.waterNeedMm,
    baseYieldQPerAcre: input.baseYieldQPerAcre,
    benchmarkPricePerQ: input.benchmarkPricePerQ,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  store.crops.push(row);
  saveMemoryStore();
  return row;
}

/* ───────────────────── 4. SOIL READINGS & SCORING ───────────────────── */
export function computeSoilHealthScore(input: {
  nitrogenKgHa: number;
  phosphorusKgHa: number;
  potassiumKgHa: number;
  ph: number;
  organicCarbonPct?: number;
}) {
  const nScore = input.nitrogenKgHa >= 140 && input.nitrogenKgHa <= 280 ? 25 : input.nitrogenKgHa >= 90 ? 18 : 10;
  const pScore = input.phosphorusKgHa >= 30 && input.phosphorusKgHa <= 70 ? 25 : input.phosphorusKgHa >= 15 ? 18 : 10;
  const kScore = input.potassiumKgHa >= 150 && input.potassiumKgHa <= 320 ? 25 : input.potassiumKgHa >= 100 ? 18 : 10;
  const phScore = input.ph >= 6.0 && input.ph <= 7.5 ? 25 : input.ph >= 5.5 && input.ph <= 8.0 ? 17 : 8;
  const ocBonus = (input.organicCarbonPct ?? 0.6) >= 0.75 ? 4 : 0;
  return Math.min(100, nScore + pScore + kScore + phScore + ocBonus);
}

export async function listUserSoilReadings(userId: number, plotId?: number) {
  const db = await getDb();
  if (db) {
    const cond = plotId ? and(eq(soilReadings.userId, userId), eq(soilReadings.plotId, plotId)) : eq(soilReadings.userId, userId);
    return db.select().from(soilReadings).where(cond).orderBy(desc(soilReadings.recordedAt)).limit(50);
  }
  const pg = await getPgSql();
  if (pg) {
    return plotId
      ? pg`SELECT id, user_id AS "userId", plot_id AS "plotId", nitrogen_kg_ha AS "nitrogenKgHa", phosphorus_kg_ha AS "phosphorusKgHa", potassium_kg_ha AS "potassiumKgHa", ph::float AS ph, ec::float AS ec, organic_carbon_pct::float AS "organicCarbonPct", moisture_pct AS "moisturePct", health_score AS "healthScore", lab_name AS "labName", source, recorded_at AS "recordedAt" FROM rytha_soil_readings WHERE user_id = ${userId} AND plot_id = ${plotId} ORDER BY recorded_at DESC LIMIT 50`
      : pg`SELECT id, user_id AS "userId", plot_id AS "plotId", nitrogen_kg_ha AS "nitrogenKgHa", phosphorus_kg_ha AS "phosphorusKgHa", potassium_kg_ha AS "potassiumKgHa", ph::float AS ph, ec::float AS ec, organic_carbon_pct::float AS "organicCarbonPct", moisture_pct AS "moisturePct", health_score AS "healthScore", lab_name AS "labName", source, recorded_at AS "recordedAt" FROM rytha_soil_readings WHERE user_id = ${userId} ORDER BY recorded_at DESC LIMIT 50`;
  }
  return getMemoryStore().soilReadings.filter((s) => s.userId === userId && (!plotId || s.plotId === plotId));
}

export async function createSoilReading(
  userId: number,
  input: {
    plotId: number;
    nitrogenKgHa: number;
    phosphorusKgHa: number;
    potassiumKgHa: number;
    ph: number;
    ec?: number;
    organicCarbonPct?: number;
    moisturePct?: number;
    labName?: string | null;
    source?: "lab" | "sensor" | "estimate";
  },
) {
  const owned = await getOwnedPlot(userId, input.plotId);
  if (!owned) return undefined;
  const healthScore = computeSoilHealthScore(input);
  const db = await getDb();
  if (db) {
    const res = await db.insert(soilReadings).values({
      userId,
      plotId: input.plotId,
      nitrogenKgHa: input.nitrogenKgHa,
      phosphorusKgHa: input.phosphorusKgHa,
      potassiumKgHa: input.potassiumKgHa,
      ph: input.ph,
      ec: input.ec ?? 0.45,
      organicCarbonPct: input.organicCarbonPct ?? 0.62,
      moisturePct: input.moisturePct ?? null,
      healthScore,
      labName: input.labName ?? null,
      source: input.source ?? "lab",
    });
    const rows = await db.select().from(soilReadings).where(eq(soilReadings.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_soil_readings (user_id, plot_id, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha, ph, ec, organic_carbon_pct, moisture_pct, health_score, lab_name, source)
      VALUES (${userId}, ${input.plotId}, ${input.nitrogenKgHa}, ${input.phosphorusKgHa}, ${input.potassiumKgHa}, ${input.ph}, ${input.ec ?? 0.45}, ${input.organicCarbonPct ?? 0.62}, ${input.moisturePct ?? null}, ${healthScore}, ${input.labName ?? null}, ${input.source ?? "lab"})
      RETURNING id, user_id AS "userId", plot_id AS "plotId", nitrogen_kg_ha AS "nitrogenKgHa", phosphorus_kg_ha AS "phosphorusKgHa", potassium_kg_ha AS "potassiumKgHa", ph::float AS ph, ec::float AS ec, organic_carbon_pct::float AS "organicCarbonPct", moisture_pct AS "moisturePct", health_score AS "healthScore", lab_name AS "labName", source, recorded_at AS "recordedAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const created = {
    id: ++store.nextId,
    userId,
    plotId: input.plotId,
    nitrogenKgHa: input.nitrogenKgHa,
    phosphorusKgHa: input.phosphorusKgHa,
    potassiumKgHa: input.potassiumKgHa,
    ph: input.ph,
    ec: input.ec ?? 0.45,
    organicCarbonPct: input.organicCarbonPct ?? 0.62,
    moisturePct: input.moisturePct ?? null,
    healthScore,
    labName: input.labName ?? null,
    source: (input.source ?? "lab") as "lab" | "sensor" | "estimate",
    recordedAt: new Date().toISOString(),
  };
  store.soilReadings.unshift(created);
  saveMemoryStore();
  return created;
}

/* ───────────────────── 5. IOT DEVICES & TELEMETRY HISTORY ───────────────────── */
export async function listUserIotDevices(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(iotDevices).where(eq(iotDevices.userId, userId)).orderBy(desc(iotDevices.updatedAt));
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, user_id AS "userId", plot_id AS "plotId", device_name AS "deviceName", device_type AS "deviceType",
             device_token AS "deviceToken", status, battery_level AS "batteryLevel", firmware_version AS "firmwareVersion",
             is_simulated AS "isSimulated", last_seen_at AS "lastSeenAt", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM rytha_iot_devices WHERE user_id = ${userId} ORDER BY updated_at DESC
    `;
  }
  return getMemoryStore().iotDevices.filter((d) => d.userId === userId);
}

export async function createIotDevice(
  userId: number,
  input: {
    plotId: number;
    deviceName: string;
    deviceType: "esp32" | "soil_moisture" | "temp_humidity" | "water_level" | "pump_relay";
    firmwareVersion?: string;
    isSimulated?: boolean;
  },
) {
  const owned = await getOwnedPlot(userId, input.plotId);
  if (!owned) return undefined;
  const deviceToken = `rytha_dev_${randomBytes(24).toString("hex")}`;
  const db = await getDb();
  if (db) {
    const res = await db.insert(iotDevices).values({
      userId,
      plotId: input.plotId,
      deviceName: input.deviceName,
      deviceType: input.deviceType,
      deviceToken,
      status: "offline",
      batteryLevel: 100,
      firmwareVersion: input.firmwareVersion ?? "v2.1.0",
      isSimulated: input.isSimulated ?? false,
    });
    const rows = await db.select().from(iotDevices).where(eq(iotDevices.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_iot_devices (user_id, plot_id, device_name, device_type, device_token, status, battery_level, firmware_version, is_simulated)
      VALUES (${userId}, ${input.plotId}, ${input.deviceName}, ${input.deviceType}, ${deviceToken}, 'offline', 100, ${input.firmwareVersion ?? "v2.1.0"}, ${input.isSimulated ?? false})
      RETURNING id, user_id AS "userId", plot_id AS "plotId", device_name AS "deviceName", device_type AS "deviceType",
                device_token AS "deviceToken", status, battery_level AS "batteryLevel", firmware_version AS "firmwareVersion",
                is_simulated AS "isSimulated", last_seen_at AS "lastSeenAt", created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  const created = {
    id: ++store.nextId,
    userId,
    plotId: input.plotId,
    deviceName: input.deviceName,
    deviceType: input.deviceType,
    deviceToken,
    status: "offline" as const,
    batteryLevel: 100,
    firmwareVersion: input.firmwareVersion ?? "v2.1.0",
    isSimulated: input.isSimulated ?? false,
    lastSeenAt: null,
    createdAt: now,
    updatedAt: now,
  };
  store.iotDevices.unshift(created);
  saveMemoryStore();
  return created;
}

export async function rotateIotDeviceToken(userId: number, deviceId: number) {
  const newToken = `rytha_dev_${randomBytes(24).toString("hex")}`;
  const db = await getDb();
  if (db) {
    await db.update(iotDevices).set({ deviceToken: newToken }).where(and(eq(iotDevices.id, deviceId), eq(iotDevices.userId, userId)));
    const rows = await db.select().from(iotDevices).where(and(eq(iotDevices.id, deviceId), eq(iotDevices.userId, userId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      UPDATE rytha_iot_devices SET device_token = ${newToken}, updated_at = NOW()
      WHERE id = ${deviceId} AND user_id = ${userId}
      RETURNING id, user_id AS "userId", plot_id AS "plotId", device_name AS "deviceName", device_type AS "deviceType",
                device_token AS "deviceToken", status, battery_level AS "batteryLevel", is_simulated AS "isSimulated", last_seen_at AS "lastSeenAt"
    `;
    return rows[0];
  }
  const dev = getMemoryStore().iotDevices.find((d) => d.id === deviceId && d.userId === userId);
  if (!dev) return undefined;
  dev.deviceToken = newToken;
  dev.updatedAt = new Date().toISOString();
  saveMemoryStore();
  return dev;
}

export async function getIotDeviceByToken(token: string) {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(iotDevices).where(eq(iotDevices.deviceToken, token)).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      SELECT id, user_id AS "userId", plot_id AS "plotId", device_name AS "deviceName", device_type AS "deviceType",
             device_token AS "deviceToken", status, battery_level AS "batteryLevel", is_simulated AS "isSimulated",
             last_seen_at AS "lastSeenAt"
      FROM rytha_iot_devices WHERE device_token = ${token} LIMIT 1
    `;
    return rows[0];
  }
  return getMemoryStore().iotDevices.find((d) => d.deviceToken === token);
}

export async function markIotDeviceSeen(deviceId: number, batteryLevel: number, isSimulated: boolean) {
  const now = new Date();
  const db = await getDb();
  if (db) {
    await db
      .update(iotDevices)
      .set({ status: "online", batteryLevel, isSimulated, lastSeenAt: now })
      .where(eq(iotDevices.id, deviceId));
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    await pg`UPDATE rytha_iot_devices SET status = 'online', battery_level = ${batteryLevel}, is_simulated = ${isSimulated}, last_seen_at = NOW(), updated_at = NOW() WHERE id = ${deviceId}`;
    return true;
  }
  const dev = getMemoryStore().iotDevices.find((d) => d.id === deviceId);
  if (dev) {
    dev.status = "online";
    dev.batteryLevel = batteryLevel;
    dev.isSimulated = isSimulated;
    dev.lastSeenAt = now.toISOString();
    dev.updatedAt = now.toISOString();
    saveMemoryStore();
  }
  return true;
}

export async function getPlotSensorHistory(userId: number, plotId?: number, hours = 168) {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000);
  const db = await getDb();
  if (db) {
    const cond = plotId
      ? and(eq(sensorReadings.userId, userId), eq(sensorReadings.plotId, plotId), gte(sensorReadings.recordedAt, since))
      : and(eq(sensorReadings.userId, userId), gte(sensorReadings.recordedAt, since));
    return db.select().from(sensorReadings).where(cond).orderBy(sensorReadings.recordedAt).limit(300);
  }
  const pg = await getPgSql();
  if (pg) {
    return plotId
      ? pg`SELECT id, user_id AS "userId", plot_id AS "plotId", device_id AS "deviceId", moisture, temperature, humidity, water_level AS "waterLevel", soil_ph::float AS "soilPh", battery, source, recorded_at AS "recordedAt" FROM rytha_sensor_readings WHERE user_id = ${userId} AND plot_id = ${plotId} AND recorded_at >= ${since} ORDER BY recorded_at ASC LIMIT 300`
      : pg`SELECT id, user_id AS "userId", plot_id AS "plotId", device_id AS "deviceId", moisture, temperature, humidity, water_level AS "waterLevel", soil_ph::float AS "soilPh", battery, source, recorded_at AS "recordedAt" FROM rytha_sensor_readings WHERE user_id = ${userId} AND recorded_at >= ${since} ORDER BY recorded_at ASC LIMIT 300`;
  }
  return getMemoryStore().readings
    .filter((r) => r.userId === userId && (!plotId || r.plotId === plotId) && new Date(r.recordedAt).getTime() >= since.getTime())
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
    .slice(-300);
}

/* ───────────────────── 6. WEATHER & MARKET HISTORY ───────────────────── */
export async function saveWeatherSnapshot(input: {
  userId?: number | null;
  locationKey: string;
  latitude: number;
  longitude: number;
  temperature: number;
  humidity: number;
  rainProbability: number;
  windSpeed: number;
  et0DailyMm: number;
  weatherCode: number;
  alertLevel: "none" | "advisory" | "warning" | "severe";
  summary: string;
  source: "open-meteo" | "fallback";
}) {
  const db = await getDb();
  if (db) {
    await db.insert(weatherData).values({
      userId: input.userId ?? null,
      locationKey: input.locationKey,
      latitude: input.latitude,
      longitude: input.longitude,
      temperature: input.temperature,
      humidity: input.humidity,
      rainProbability: input.rainProbability,
      windSpeed: input.windSpeed,
      et0DailyMm: input.et0DailyMm,
      weatherCode: input.weatherCode,
      alertLevel: input.alertLevel,
      summary: input.summary.slice(0, 255),
      source: input.source,
    });
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    await pg`
      INSERT INTO rytha_weather_data (user_id, location_key, latitude, longitude, temperature, humidity, rain_probability, wind_speed, et0_daily_mm, weather_code, alert_level, summary, source)
      VALUES (${input.userId ?? null}, ${input.locationKey}, ${input.latitude}, ${input.longitude}, ${input.temperature}, ${input.humidity}, ${input.rainProbability}, ${input.windSpeed}, ${input.et0DailyMm}, ${input.weatherCode}, ${input.alertLevel}, ${input.summary.slice(0, 255)}, ${input.source})
    `;
    return true;
  }
  const store = getMemoryStore();
  store.weatherData.unshift({
    id: ++store.nextId,
    userId: input.userId ?? null,
    locationKey: input.locationKey,
    latitude: input.latitude,
    longitude: input.longitude,
    temperature: input.temperature,
    humidity: input.humidity,
    rainProbability: input.rainProbability,
    windSpeed: input.windSpeed,
    et0DailyMm: input.et0DailyMm,
    weatherCode: input.weatherCode,
    alertLevel: input.alertLevel,
    summary: input.summary,
    source: input.source,
    fetchedAt: new Date().toISOString(),
  });
  store.weatherData = store.weatherData.slice(0, 120);
  saveMemoryStore();
  return true;
}

export async function saveMarketPriceRows(
  rows: Array<{
    commodity: string;
    mandi: string;
    district?: string | null;
    state?: string | null;
    minPrice?: number | null;
    maxPrice?: number | null;
    modalPrice: number;
    changePct?: number;
    arrivalDate?: string | null;
    source: "ceda-agmarknet" | "data-gov-in" | "fallback";
  }>,
) {
  if (!rows.length) return;
  const limited = rows.slice(0, 12);
  const db = await getDb();
  if (db) {
    await db.insert(marketPrices).values(
      limited.map((r) => ({
        commodity: r.commodity,
        mandi: r.mandi.slice(0, 140),
        district: r.district ?? null,
        state: r.state ?? null,
        minPrice: r.minPrice ?? null,
        maxPrice: r.maxPrice ?? null,
        modalPrice: r.modalPrice,
        changePct: r.changePct ?? 0,
        arrivalDate: r.arrivalDate ?? null,
        source: r.source,
      })),
    );
    return;
  }
  const pg = await getPgSql();
  if (pg) {
    for (const r of limited) {
      await pg`
        INSERT INTO rytha_market_prices (commodity, mandi, district, state, min_price, max_price, modal_price, change_pct, arrival_date, source)
        VALUES (${r.commodity}, ${r.mandi.slice(0, 140)}, ${r.district ?? null}, ${r.state ?? null}, ${r.minPrice ?? null}, ${r.maxPrice ?? null}, ${r.modalPrice}, ${r.changePct ?? 0}, ${r.arrivalDate ?? null}, ${r.source})
      `;
    }
    return;
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  for (const r of limited) {
    store.marketPrices.unshift({
      id: ++store.nextId,
      commodity: r.commodity,
      mandi: r.mandi,
      district: r.district ?? null,
      state: r.state ?? null,
      minPrice: r.minPrice ?? null,
      maxPrice: r.maxPrice ?? null,
      modalPrice: r.modalPrice,
      changePct: r.changePct ?? 0,
      arrivalDate: r.arrivalDate ?? null,
      source: r.source,
      recordedAt: now,
    });
  }
  store.marketPrices = store.marketPrices.slice(0, 200);
  saveMemoryStore();
}

export async function getMarketPriceHistory(commodity: string) {
  const db = await getDb();
  if (db) {
    return db.select().from(marketPrices).where(eq(marketPrices.commodity, commodity)).orderBy(desc(marketPrices.recordedAt)).limit(30);
  }
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, commodity, mandi, district, state, min_price AS "minPrice", max_price AS "maxPrice",
             modal_price AS "modalPrice", change_pct::float AS "changePct", arrival_date AS "arrivalDate",
             source, recorded_at AS "recordedAt"
      FROM rytha_market_prices WHERE lower(commodity) = lower(${commodity}) ORDER BY recorded_at DESC LIMIT 30
    `;
  }
  return getMemoryStore().marketPrices.filter((m) => m.commodity.toLowerCase() === commodity.toLowerCase()).slice(0, 30);
}

/* ───────────────────── 7. AI ASSISTANT CONVERSATIONS ───────────────────── */
export async function listAiConversations(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(aiConversations).where(eq(aiConversations.userId, userId)).orderBy(desc(aiConversations.updatedAt)).limit(30);
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, user_id AS "userId", title, language, crop_context AS "cropContext", plot_id AS "plotId", created_at AS "createdAt", updated_at AS "updatedAt" FROM rytha_ai_conversations WHERE user_id = ${userId} ORDER BY updated_at DESC LIMIT 30`;
  }
  return getMemoryStore().aiConversations.filter((c) => c.userId === userId).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function createAiConversation(userId: number, input: { title: string; language?: string; cropContext?: string | null; plotId?: number | null }) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(aiConversations).values({
      userId,
      title: input.title.slice(0, 160),
      language: input.language ?? "English",
      cropContext: input.cropContext ?? null,
      plotId: input.plotId ?? null,
    });
    const rows = await db.select().from(aiConversations).where(eq(aiConversations.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_ai_conversations (user_id, title, language, crop_context, plot_id)
      VALUES (${userId}, ${input.title.slice(0, 160)}, ${input.language ?? "English"}, ${input.cropContext ?? null}, ${input.plotId ?? null})
      RETURNING id, user_id AS "userId", title, language, crop_context AS "cropContext", plot_id AS "plotId", created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  const row = {
    id: ++store.nextId,
    userId,
    title: input.title.slice(0, 160),
    language: input.language ?? "English",
    cropContext: input.cropContext ?? null,
    plotId: input.plotId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  store.aiConversations.unshift(row);
  saveMemoryStore();
  return row;
}

export async function getAiConversationMessages(userId: number, conversationId: number) {
  const db = await getDb();
  if (db) {
    return db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, conversationId), eq(aiMessages.userId, userId)))
      .orderBy(aiMessages.createdAt)
      .limit(100);
  }
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, conversation_id AS "conversationId", user_id AS "userId", role, content, image_url AS "imageUrl", provider_mode AS "providerMode", created_at AS "createdAt"
      FROM rytha_ai_messages WHERE conversation_id = ${conversationId} AND user_id = ${userId} ORDER BY created_at ASC LIMIT 100
    `;
  }
  return getMemoryStore().aiMessages.filter((m) => m.conversationId === conversationId && m.userId === userId);
}

export async function appendAiMessage(input: {
  conversationId: number;
  userId: number;
  role: "user" | "assistant";
  content: string;
  imageUrl?: string | null;
  providerMode?: string;
}) {
  const db = await getDb();
  if (db) {
    await db.insert(aiMessages).values({
      conversationId: input.conversationId,
      userId: input.userId,
      role: input.role,
      content: input.content,
      imageUrl: input.imageUrl ?? null,
      providerMode: input.providerMode ?? "agronomic-fallback",
    });
    await db.update(aiConversations).set({ updatedAt: new Date() }).where(and(eq(aiConversations.id, input.conversationId), eq(aiConversations.userId, input.userId)));
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    await pg`
      INSERT INTO rytha_ai_messages (conversation_id, user_id, role, content, image_url, provider_mode)
      VALUES (${input.conversationId}, ${input.userId}, ${input.role}, ${input.content}, ${input.imageUrl ?? null}, ${input.providerMode ?? "agronomic-fallback"})
    `;
    await pg`UPDATE rytha_ai_conversations SET updated_at = NOW() WHERE id = ${input.conversationId} AND user_id = ${input.userId}`;
    return true;
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  store.aiMessages.push({
    id: ++store.nextId,
    conversationId: input.conversationId,
    userId: input.userId,
    role: input.role,
    content: input.content,
    imageUrl: input.imageUrl ?? null,
    providerMode: input.providerMode ?? "agronomic-fallback",
    createdAt: now,
  });
  const conv = store.aiConversations.find((c) => c.id === input.conversationId && c.userId === input.userId);
  if (conv) conv.updatedAt = now;
  saveMemoryStore();
  return true;
}

/* ───────────────────── 8. SMART IRRIGATION SCHEDULES & AUTHORIZATION ───────────────────── */
export async function listIrrigationSchedules(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(irrigationSchedules).where(eq(irrigationSchedules.userId, userId)).orderBy(desc(irrigationSchedules.updatedAt));
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, user_id AS "userId", plot_id AS "plotId", crop, growth_stage AS "growthStage",
             min_moisture_threshold AS "minMoistureThreshold", target_moisture AS "targetMoisture",
             preferred_window AS "preferredWindow", duration_minutes AS "durationMinutes",
             auto_hold_on_rain AS "autoHoldOnRain", pump_authorized AS "pumpAuthorized",
             safety_max_moisture AS "safetyMaxMoisture", is_active AS "isActive",
             last_triggered_at AS "lastTriggeredAt", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM rytha_irrigation_schedules WHERE user_id = ${userId} ORDER BY updated_at DESC
    `;
  }
  return getMemoryStore().irrigationSchedules.filter((s) => s.userId === userId);
}

export async function upsertIrrigationSchedule(
  userId: number,
  input: {
    id?: number;
    plotId: number;
    crop: string;
    growthStage: string;
    minMoistureThreshold: number;
    targetMoisture: number;
    preferredWindow: string;
    durationMinutes: number;
    autoHoldOnRain: boolean;
    pumpAuthorized: boolean;
    safetyMaxMoisture: number;
    isActive: boolean;
  },
) {
  const owned = await getOwnedPlot(userId, input.plotId);
  if (!owned) return undefined;
  const db = await getDb();
  if (db) {
    if (input.id) {
      await db
        .update(irrigationSchedules)
        .set({
          plotId: input.plotId,
          crop: input.crop,
          growthStage: input.growthStage,
          minMoistureThreshold: input.minMoistureThreshold,
          targetMoisture: input.targetMoisture,
          preferredWindow: input.preferredWindow,
          durationMinutes: input.durationMinutes,
          autoHoldOnRain: input.autoHoldOnRain,
          pumpAuthorized: input.pumpAuthorized,
          safetyMaxMoisture: input.safetyMaxMoisture,
          isActive: input.isActive,
        })
        .where(and(eq(irrigationSchedules.id, input.id), eq(irrigationSchedules.userId, userId)));
      const rows = await db.select().from(irrigationSchedules).where(eq(irrigationSchedules.id, input.id)).limit(1);
      return rows[0];
    }
    const res = await db.insert(irrigationSchedules).values({ userId, ...input });
    const rows = await db.select().from(irrigationSchedules).where(eq(irrigationSchedules.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    if (input.id) {
      const rows = await pg`
        UPDATE rytha_irrigation_schedules
        SET plot_id = ${input.plotId}, crop = ${input.crop}, growth_stage = ${input.growthStage},
            min_moisture_threshold = ${input.minMoistureThreshold}, target_moisture = ${input.targetMoisture},
            preferred_window = ${input.preferredWindow}, duration_minutes = ${input.durationMinutes},
            auto_hold_on_rain = ${input.autoHoldOnRain}, pump_authorized = ${input.pumpAuthorized},
            safety_max_moisture = ${input.safetyMaxMoisture}, is_active = ${input.isActive}, updated_at = NOW()
        WHERE id = ${input.id} AND user_id = ${userId}
        RETURNING id, user_id AS "userId", plot_id AS "plotId", crop, growth_stage AS "growthStage",
                  min_moisture_threshold AS "minMoistureThreshold", target_moisture AS "targetMoisture",
                  preferred_window AS "preferredWindow", duration_minutes AS "durationMinutes",
                  auto_hold_on_rain AS "autoHoldOnRain", pump_authorized AS "pumpAuthorized",
                  safety_max_moisture AS "safetyMaxMoisture", is_active AS "isActive",
                  last_triggered_at AS "lastTriggeredAt"
      `;
      return rows[0];
    }
    const rows = await pg`
      INSERT INTO rytha_irrigation_schedules (user_id, plot_id, crop, growth_stage, min_moisture_threshold, target_moisture, preferred_window, duration_minutes, auto_hold_on_rain, pump_authorized, safety_max_moisture, is_active)
      VALUES (${userId}, ${input.plotId}, ${input.crop}, ${input.growthStage}, ${input.minMoistureThreshold}, ${input.targetMoisture}, ${input.preferredWindow}, ${input.durationMinutes}, ${input.autoHoldOnRain}, ${input.pumpAuthorized}, ${input.safetyMaxMoisture}, ${input.isActive})
      RETURNING id, user_id AS "userId", plot_id AS "plotId", crop, growth_stage AS "growthStage",
                min_moisture_threshold AS "minMoistureThreshold", target_moisture AS "targetMoisture",
                preferred_window AS "preferredWindow", duration_minutes AS "durationMinutes",
                auto_hold_on_rain AS "autoHoldOnRain", pump_authorized AS "pumpAuthorized",
                safety_max_moisture AS "safetyMaxMoisture", is_active AS "isActive",
                last_triggered_at AS "lastTriggeredAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  if (input.id) {
    const existing = store.irrigationSchedules.find((s) => s.id === input.id && s.userId === userId);
    if (existing) {
      Object.assign(existing, input, { updatedAt: now });
      saveMemoryStore();
      return existing;
    }
  }
  const row = {
    id: ++store.nextId,
    userId,
    plotId: input.plotId,
    crop: input.crop,
    growthStage: input.growthStage,
    minMoistureThreshold: input.minMoistureThreshold,
    targetMoisture: input.targetMoisture,
    preferredWindow: input.preferredWindow,
    durationMinutes: input.durationMinutes,
    autoHoldOnRain: input.autoHoldOnRain,
    pumpAuthorized: input.pumpAuthorized,
    safetyMaxMoisture: input.safetyMaxMoisture,
    isActive: input.isActive,
    lastTriggeredAt: null,
    createdAt: now,
    updatedAt: now,
  };
  store.irrigationSchedules.unshift(row);
  saveMemoryStore();
  return row;
}

export async function listIrrigationHistory(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(irrigationHistory).where(eq(irrigationHistory.userId, userId)).orderBy(desc(irrigationHistory.irrigatedAt)).limit(40);
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT id, user_id AS "userId", plot_id AS "plotId", schedule_id AS "scheduleId", method,
             liters_applied AS "litersApplied", duration_minutes AS "durationMinutes",
             triggered_by AS "triggeredBy", moisture_before AS "moistureBefore",
             moisture_after AS "moistureAfter", status, safety_note AS "safetyNote", irrigated_at AS "irrigatedAt"
      FROM rytha_irrigation_history WHERE user_id = ${userId} ORDER BY irrigated_at DESC LIMIT 40
    `;
  }
  return getMemoryStore().irrigationHistory.filter((h) => h.userId === userId).slice(0, 40);
}

export async function triggerAuthorizedIrrigation(input: {
  userId: number;
  plotId: number;
  scheduleId?: number;
  farmerAuthorizedConfirmed: boolean;
  rainProbability?: number;
  overrideRainHold?: boolean;
  durationMinutes?: number;
}) {
  const plot = await getOwnedPlot(input.userId, input.plotId);
  if (!plot) throw new Error("Plot not found");
  const schedules = await listIrrigationSchedules(input.userId);
  const schedule = (schedules as Array<Record<string, unknown>>).find((s) =>
    input.scheduleId ? Number(s.id) === input.scheduleId : Number(s.plotId) === input.plotId,
  );
  const latest = await getLatestSensorReadingForPlot(input.plotId);
  const currentMoisture = latest?.moisture ?? null;
  const safetyMax = Number(schedule?.safetyMaxMoisture ?? 78);
  const durationMinutes = input.durationMinutes ?? Number(schedule?.durationMinutes ?? 30);
  const method = (plot.irrigationMethod === "sprinkler" || plot.irrigationMethod === "flood" ? plot.irrigationMethod : "drip") as "drip" | "sprinkler" | "flood";
  const flowLitersPerMin = method === "drip" ? 42 : method === "sprinkler" ? 85 : 150;
  const estimatedLiters = Math.round(durationMinutes * flowLitersPerMin * Number(plot.areaAcres ?? 1));

  let status: "completed" | "blocked_safety" = "completed";
  let safetyNote = "Farmer authorized and safety checks passed.";

  if (!input.farmerAuthorizedConfirmed || (schedule && !schedule.pumpAuthorized)) {
    status = "blocked_safety";
    safetyNote = "Blocked: Explicit farmer pump authorization and schedule permission are required.";
  } else if (currentMoisture !== null && currentMoisture >= safetyMax) {
    status = "blocked_safety";
    safetyNote = `Blocked: Current soil moisture (${currentMoisture}%) is already at or above safety maximum (${safetyMax}%).`;
  } else if ((schedule?.autoHoldOnRain ?? true) && (input.rainProbability ?? 0) >= 60 && !input.overrideRainHold) {
    status = "blocked_safety";
    safetyNote = `Blocked: Rain hold active (${input.rainProbability}% rain expected). Confirm rain override if irrigation is still required.`;
  }

  const litersApplied = status === "completed" ? estimatedLiters : 0;

  const db = await getDb();
  if (db) {
    await db.insert(irrigationHistory).values({
      userId: input.userId,
      plotId: input.plotId,
      scheduleId: schedule ? Number(schedule.id) : null,
      method,
      litersApplied,
      durationMinutes,
      triggeredBy: "farmer_manual",
      moistureBefore: currentMoisture,
      moistureAfter: status === "completed" && currentMoisture !== null ? Math.min(90, currentMoisture + 12) : currentMoisture,
      status,
      safetyNote,
    });
    if (status === "completed" && schedule) {
      await db.update(irrigationSchedules).set({ lastTriggeredAt: new Date() }).where(eq(irrigationSchedules.id, Number(schedule.id)));
    }
  } else {
    const pg = await getPgSql();
    if (pg) {
      await pg`
        INSERT INTO rytha_irrigation_history (user_id, plot_id, schedule_id, method, liters_applied, duration_minutes, triggered_by, moisture_before, moisture_after, status, safety_note)
        VALUES (${input.userId}, ${input.plotId}, ${schedule ? Number(schedule.id) : null}, ${method}, ${litersApplied}, ${durationMinutes}, 'farmer_manual', ${currentMoisture}, ${status === "completed" && currentMoisture !== null ? Math.min(90, currentMoisture + 12) : currentMoisture}, ${status}, ${safetyNote})
      `;
      if (status === "completed" && schedule) {
        await pg`UPDATE rytha_irrigation_schedules SET last_triggered_at = NOW(), updated_at = NOW() WHERE id = ${Number(schedule.id)}`;
      }
    } else {
      const store = getMemoryStore();
      store.irrigationHistory.unshift({
        id: ++store.nextId,
        userId: input.userId,
        plotId: input.plotId,
        scheduleId: schedule ? Number(schedule.id) : null,
        method,
        litersApplied,
        durationMinutes,
        triggeredBy: "farmer_manual",
        moistureBefore: currentMoisture,
        moistureAfter: status === "completed" && currentMoisture !== null ? Math.min(90, currentMoisture + 12) : currentMoisture,
        status,
        safetyNote,
        irrigatedAt: new Date().toISOString(),
      });
      if (status === "completed" && schedule) {
        const memSched = store.irrigationSchedules.find((s) => s.id === Number(schedule.id));
        if (memSched) memSched.lastTriggeredAt = new Date().toISOString();
      }
      saveMemoryStore();
    }
  }

  if (status === "completed") {
    await logWaterUsage(input.userId, plot.name, litersApplied, litersApplied, method);
  }

  await recordAuditLog({
    userId: input.userId,
    actorRole: "user",
    action: "irrigation.trigger",
    resourceType: "plot",
    resourceId: String(input.plotId),
    status: status === "completed" ? "success" : "blocked",
    metadataJson: JSON.stringify({ litersApplied, safetyNote, currentMoisture }),
  });

  return { status, safetyNote, litersApplied, durationMinutes, method, plotName: plot.name };
}

/* ───────────────────── 9. CROP RECOMMENDATIONS ───────────────────── */
export async function saveCropRecommendation(
  userId: number,
  input: {
    plotId?: number | null;
    category: "crop_selection" | "fertilizer" | "irrigation" | "pest" | "rotation";
    crop: string;
    title: string;
    summary: string;
    detailsJson?: string | null;
    confidence?: number;
    source?: string;
  },
) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(cropRecommendations).values({ userId, ...input });
    const rows = await db.select().from(cropRecommendations).where(eq(cropRecommendations.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_crop_recommendations (user_id, plot_id, category, crop, title, summary, details_json, confidence, source)
      VALUES (${userId}, ${input.plotId ?? null}, ${input.category}, ${input.crop}, ${input.title}, ${input.summary}, ${input.detailsJson ?? null}, ${input.confidence ?? 80}, ${input.source ?? "agronomy-engine"})
      RETURNING id, user_id AS "userId", plot_id AS "plotId", category, crop, title, summary, details_json AS "detailsJson", confidence, source, created_at AS "createdAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const row = {
    id: ++store.nextId,
    userId,
    plotId: input.plotId ?? null,
    category: input.category,
    crop: input.crop,
    title: input.title,
    summary: input.summary,
    detailsJson: input.detailsJson ?? null,
    confidence: input.confidence ?? 80,
    source: input.source ?? "agronomy-engine",
    createdAt: new Date().toISOString(),
  };
  store.cropRecommendations.unshift(row);
  saveMemoryStore();
  return row;
}

export async function listCropRecommendations(userId: number) {
  const db = await getDb();
  if (db) return db.select().from(cropRecommendations).where(eq(cropRecommendations.userId, userId)).orderBy(desc(cropRecommendations.createdAt)).limit(30);
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, user_id AS "userId", plot_id AS "plotId", category, crop, title, summary, details_json AS "detailsJson", confidence, source, created_at AS "createdAt" FROM rytha_crop_recommendations WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 30`;
  }
  return getMemoryStore().cropRecommendations.filter((r) => r.userId === userId).slice(0, 30);
}

/* ───────────────────── 10. NOTIFICATIONS CENTER ───────────────────── */
export async function createNotification(input: {
  userId: number;
  category: "weather" | "disease" | "low_moisture" | "irrigation" | "market_price" | "harvest" | "sensor_connectivity" | "announcement";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  actionView?: string | null;
}) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(notifications).values({
      userId: input.userId,
      category: input.category,
      severity: input.severity,
      title: input.title.slice(0, 160),
      message: input.message,
      actionView: input.actionView ?? null,
    });
    const rows = await db.select().from(notifications).where(eq(notifications.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_notifications (user_id, category, severity, title, message, action_view)
      VALUES (${input.userId}, ${input.category}, ${input.severity}, ${input.title.slice(0, 160)}, ${input.message}, ${input.actionView ?? null})
      RETURNING id, user_id AS "userId", category, severity, title, message, action_view AS "actionView", is_read AS "isRead", read_at AS "readAt", created_at AS "createdAt"
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const row = {
    id: ++store.nextId,
    userId: input.userId,
    category: input.category,
    severity: input.severity,
    title: input.title.slice(0, 160),
    message: input.message,
    actionView: input.actionView ?? null,
    isRead: false,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(row);
  store.notifications = store.notifications.slice(0, 200);
  saveMemoryStore();
  return row;
}

export async function listUserNotifications(userId: number, category?: string) {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(50);
    return category ? rows.filter((r) => r.category === category) : rows;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`SELECT id, user_id AS "userId", category, severity, title, message, action_view AS "actionView", is_read AS "isRead", read_at AS "readAt", created_at AS "createdAt" FROM rytha_notifications WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 50`;
    return category ? rows.filter((r) => r.category === category) : rows;
  }
  return getMemoryStore().notifications.filter((n) => n.userId === userId && (!category || n.category === category)).slice(0, 50);
}

export async function markNotificationRead(userId: number, id?: number) {
  const db = await getDb();
  if (db) {
    if (id) {
      await db.update(notifications).set({ isRead: true, readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
    } else {
      await db.update(notifications).set({ isRead: true, readAt: new Date() }).where(eq(notifications.userId, userId));
    }
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    if (id) {
      await pg`UPDATE rytha_notifications SET is_read = true, read_at = NOW() WHERE id = ${id} AND user_id = ${userId}`;
    } else {
      await pg`UPDATE rytha_notifications SET is_read = true, read_at = NOW() WHERE user_id = ${userId}`;
    }
    return true;
  }
  const store = getMemoryStore();
  const now = new Date().toISOString();
  for (const n of store.notifications) {
    if (n.userId === userId && (!id || n.id === id)) {
      n.isRead = true;
      n.readAt = now;
    }
  }
  saveMemoryStore();
  return true;
}

/* ───────────────────── 11. COMMUNITY FOLLOWS & MODERATION REPORTS ───────────────────── */
export async function toggleFarmerFollow(followerId: number, followingId: number) {
  if (followerId === followingId) return { following: false };
  const db = await getDb();
  if (db) {
    const existing = await db.select().from(farmerFollows).where(and(eq(farmerFollows.followerId, followerId), eq(farmerFollows.followingId, followingId))).limit(1);
    if (existing[0]) {
      await db.delete(farmerFollows).where(eq(farmerFollows.id, existing[0].id));
      return { following: false };
    }
    await db.insert(farmerFollows).values({ followerId, followingId });
    return { following: true };
  }
  const pg = await getPgSql();
  if (pg) {
    const existing = await pg`SELECT id FROM rytha_farmer_follows WHERE follower_id = ${followerId} AND following_id = ${followingId} LIMIT 1`;
    if (existing[0]) {
      await pg`DELETE FROM rytha_farmer_follows WHERE id = ${existing[0].id}`;
      return { following: false };
    }
    await pg`INSERT INTO rytha_farmer_follows (follower_id, following_id) VALUES (${followerId}, ${followingId})`;
    return { following: true };
  }
  const store = getMemoryStore();
  const idx = store.farmerFollows.findIndex((f) => f.followerId === followerId && f.followingId === followingId);
  if (idx >= 0) {
    store.farmerFollows.splice(idx, 1);
    saveMemoryStore();
    return { following: false };
  }
  store.farmerFollows.push({ id: ++store.nextId, followerId, followingId, createdAt: new Date().toISOString() });
  saveMemoryStore();
  return { following: true };
}

export async function reportCommunityPost(userId: number, postId: number, reason: string) {
  const db = await getDb();
  if (db) {
    const res = await db.insert(communityReports).values({ postId, reporterUserId: userId, reason: reason.slice(0, 255) });
    await db.update(communityPosts).set({ moderationStatus: "flagged" }).where(eq(communityPosts.id, postId));
    const rows = await db.select().from(communityReports).where(eq(communityReports.id, Number(res[0].insertId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_community_reports (post_id, reporter_user_id, reason)
      VALUES (${postId}, ${userId}, ${reason.slice(0, 255)})
      RETURNING id, post_id AS "postId", reporter_user_id AS "reporterUserId", reason, status, created_at AS "createdAt"
    `;
    await pg`UPDATE rytha_community_posts SET moderation_status = 'flagged' WHERE id = ${postId}`;
    return rows[0];
  }
  const store = getMemoryStore();
  const row = { id: ++store.nextId, postId, reporterUserId: userId, reason: reason.slice(0, 255), status: "pending" as const, reviewedBy: null, createdAt: new Date().toISOString(), resolvedAt: null };
  store.communityReports.unshift(row);
  const post = store.communityPosts.find((p) => p.id === postId);
  if (post) post.moderationStatus = "flagged";
  saveMemoryStore();
  return row;
}

/* ───────────────────── 12. AUDIT LOGS & ADMIN PORTAL ───────────────────── */
export async function recordAuditLog(input: {
  userId?: number | null;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  status?: "success" | "failure" | "blocked";
  metadataJson?: string | null;
  ipAddress?: string | null;
}) {
  try {
    const db = await getDb();
    if (db) {
      await db.insert(auditLogs).values({
        userId: input.userId ?? null,
        actorRole: input.actorRole ?? "user",
        action: input.action.slice(0, 120),
        resourceType: input.resourceType.slice(0, 80),
        resourceId: input.resourceId?.slice(0, 64) ?? null,
        status: input.status ?? "success",
        metadataJson: input.metadataJson ?? null,
        ipAddress: input.ipAddress ?? null,
      });
      return;
    }
    const pg = await getPgSql();
    if (pg) {
      await pg`
        INSERT INTO rytha_audit_logs (user_id, actor_role, action, resource_type, resource_id, status, metadata_json, ip_address)
        VALUES (${input.userId ?? null}, ${input.actorRole ?? "user"}, ${input.action.slice(0, 120)}, ${input.resourceType.slice(0, 80)}, ${input.resourceId?.slice(0, 64) ?? null}, ${input.status ?? "success"}, ${input.metadataJson ?? null}, ${input.ipAddress ?? null})
      `;
      return;
    }
    const store = getMemoryStore();
    store.auditLogs.unshift({
      id: ++store.nextId,
      userId: input.userId ?? null,
      actorRole: input.actorRole ?? "user",
      action: input.action.slice(0, 120),
      resourceType: input.resourceType.slice(0, 80),
      resourceId: input.resourceId?.slice(0, 64) ?? null,
      status: input.status ?? "success",
      metadataJson: input.metadataJson ?? null,
      ipAddress: input.ipAddress ?? null,
      createdAt: new Date().toISOString(),
    });
    store.auditLogs = store.auditLogs.slice(0, 400);
    saveMemoryStore();
  } catch (err) {
    console.warn("[AuditLog] write failed:", err);
  }
}

export async function listAuditLogsAdmin() {
  const db = await getDb();
  if (db) return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, user_id AS "userId", actor_role AS "actorRole", action, resource_type AS "resourceType", resource_id AS "resourceId", status, metadata_json AS "metadataJson", ip_address AS "ipAddress", created_at AS "createdAt" FROM rytha_audit_logs ORDER BY created_at DESC LIMIT 100`;
  }
  return getMemoryStore().auditLogs.slice(0, 100);
}

export async function listAllUsersAdmin() {
  const db = await getDb();
  if (db) {
    return db
      .select({
        id: users.id,
        openId: users.openId,
        name: users.name,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        farmLocation: users.farmLocation,
        preferredLanguage: users.preferredLanguage,
        lastSignedIn: users.lastSignedIn,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.lastSignedIn))
      .limit(100);
  }
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, open_id AS "openId", name, email, role, is_active AS "isActive", farm_location AS "farmLocation", preferred_language AS "preferredLanguage", last_signed_in AS "lastSignedIn", created_at AS "createdAt" FROM rytha_users ORDER BY last_signed_in DESC LIMIT 100`;
  }
  return getMemoryStore().users.map((u) => ({
    id: u.id,
    openId: u.openId,
    name: u.name,
    email: u.email,
    role: u.role,
    isActive: u.isActive ?? true,
    farmLocation: u.farmLocation,
    preferredLanguage: u.preferredLanguage,
    lastSignedIn: u.lastSignedIn,
    createdAt: u.createdAt,
  }));
}

export async function updateUserAdminStatus(adminUserId: number, targetUserId: number, updates: { isActive?: boolean; role?: "user" | "admin" }) {
  const db = await getDb();
  if (db) {
    await db.update(users).set(updates).where(eq(users.id, targetUserId));
  } else {
    const pg = await getPgSql();
    if (pg) {
      if (updates.isActive !== undefined) await pg`UPDATE rytha_users SET is_active = ${updates.isActive}, updated_at = NOW() WHERE id = ${targetUserId}`;
      if (updates.role !== undefined) await pg`UPDATE rytha_users SET role = ${updates.role}, updated_at = NOW() WHERE id = ${targetUserId}`;
    } else {
      const target = getMemoryStore().users.find((u) => u.id === targetUserId);
      if (target) {
        if (updates.isActive !== undefined) target.isActive = updates.isActive;
        if (updates.role !== undefined) target.role = updates.role;
        saveMemoryStore();
      }
    }
  }
  await recordAuditLog({
    userId: adminUserId,
    actorRole: "admin",
    action: "admin.user.update",
    resourceType: "user",
    resourceId: String(targetUserId),
    metadataJson: JSON.stringify(updates),
  });
  return true;
}

export async function listAllIotDevicesAdmin() {
  const db = await getDb();
  if (db) return db.select().from(iotDevices).orderBy(desc(iotDevices.updatedAt)).limit(100);
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, user_id AS "userId", plot_id AS "plotId", device_name AS "deviceName", device_type AS "deviceType", status, battery_level AS "batteryLevel", is_simulated AS "isSimulated", last_seen_at AS "lastSeenAt" FROM rytha_iot_devices ORDER BY updated_at DESC LIMIT 100`;
  }
  return getMemoryStore().iotDevices.slice(0, 100);
}

export async function listCommunityReportsAdmin() {
  const db = await getDb();
  if (db) {
    return db
      .select({
        id: communityReports.id,
        postId: communityReports.postId,
        reporterUserId: communityReports.reporterUserId,
        reason: communityReports.reason,
        status: communityReports.status,
        createdAt: communityReports.createdAt,
        postCaption: communityPosts.caption,
        postKind: communityPosts.kind,
      })
      .from(communityReports)
      .leftJoin(communityPosts, eq(communityReports.postId, communityPosts.id))
      .orderBy(desc(communityReports.createdAt))
      .limit(100);
  }
  const pg = await getPgSql();
  if (pg) {
    return pg`
      SELECT r.id, r.post_id AS "postId", r.reporter_user_id AS "reporterUserId", r.reason, r.status, r.created_at AS "createdAt",
             p.caption AS "postCaption", p.kind AS "postKind"
      FROM rytha_community_reports r LEFT JOIN rytha_community_posts p ON p.id = r.post_id
      ORDER BY r.created_at DESC LIMIT 100
    `;
  }
  const store = getMemoryStore();
  return store.communityReports.map((r) => {
    const post = store.communityPosts.find((p) => p.id === r.postId);
    return { ...r, postCaption: post?.caption ?? null, postKind: post?.kind ?? "post" };
  });
}

export async function moderateCommunityReportAdmin(adminUserId: number, reportId: number, action: "dismissed" | "removed") {
  const now = new Date();
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(communityReports).where(eq(communityReports.id, reportId)).limit(1);
    const report = rows[0];
    if (!report) return false;
    await db.update(communityReports).set({ status: action, reviewedBy: adminUserId, resolvedAt: now }).where(eq(communityReports.id, reportId));
    await db.update(communityPosts).set({ moderationStatus: action === "removed" ? "removed" : "active" }).where(eq(communityPosts.id, report.postId));
  } else {
    const pg = await getPgSql();
    if (pg) {
      const rows = await pg`UPDATE rytha_community_reports SET status = ${action}, reviewed_by = ${adminUserId}, resolved_at = NOW() WHERE id = ${reportId} RETURNING post_id AS "postId"`;
      if (!rows[0]) return false;
      await pg`UPDATE rytha_community_posts SET moderation_status = ${action === "removed" ? "removed" : "active"} WHERE id = ${rows[0].postId}`;
    } else {
      const store = getMemoryStore();
      const report = store.communityReports.find((r) => r.id === reportId);
      if (!report) return false;
      report.status = action;
      report.reviewedBy = adminUserId;
      report.resolvedAt = now.toISOString();
      const post = store.communityPosts.find((p) => p.id === report.postId);
      if (post) post.moderationStatus = action === "removed" ? "removed" : "active";
      saveMemoryStore();
    }
  }
  await recordAuditLog({
    userId: adminUserId,
    actorRole: "admin",
    action: "admin.community.moderate",
    resourceType: "community_report",
    resourceId: String(reportId),
    metadataJson: JSON.stringify({ action }),
  });
  return true;
}

export async function listAllReviewsAdmin() {
  const db = await getDb();
  if (db) return db.select().from(agronomistReviewRequests).orderBy(desc(agronomistReviewRequests.updatedAt)).limit(100);
  const pg = await getPgSql();
  if (pg) {
    return pg`SELECT id, user_id AS "userId", image_key AS "imageKey", crop, ai_condition AS "aiCondition", ai_confidence AS "aiConfidence", farmer_note AS "farmerNote", agronomist_reply AS "agronomistReply", status, created_at AS "createdAt", updated_at AS "updatedAt" FROM rytha_agronomist_requests ORDER BY updated_at DESC LIMIT 100`;
  }
  return getMemoryStore().reviews;
}

export async function replyAgronomistReviewAdmin(adminUserId: number, reviewId: number, replyText: string) {
  const db = await getDb();
  if (db) {
    await db
      .update(agronomistReviewRequests)
      .set({ agronomistReply: replyText, status: "resolved", repliedAt: new Date() })
      .where(eq(agronomistReviewRequests.id, reviewId));
    const rows = await db.select().from(agronomistReviewRequests).where(eq(agronomistReviewRequests.id, reviewId)).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      UPDATE rytha_agronomist_requests SET agronomist_reply = ${replyText}, status = 'resolved', replied_at = NOW(), updated_at = NOW()
      WHERE id = ${reviewId}
      RETURNING id, user_id AS "userId", crop, agronomist_reply AS "agronomistReply", status
    `;
    return rows[0];
  }
  const store = getMemoryStore();
  const review = store.reviews.find((r) => r.id === reviewId);
  if (!review) return undefined;
  review.agronomistReply = replyText;
  review.status = "resolved";
  review.repliedAt = new Date().toISOString();
  review.updatedAt = new Date().toISOString();
  saveMemoryStore();
  await recordAuditLog({
    userId: adminUserId,
    actorRole: "admin",
    action: "admin.review.reply",
    resourceType: "agronomist_review",
    resourceId: String(reviewId),
  });
  return review;
}
