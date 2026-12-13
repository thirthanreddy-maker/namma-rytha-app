import { and, count, desc, eq, ne, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { agronomistReviewRequests, announcementEvents, announcementTranslations, announcements, communityComments, communityPostLikes, communityPosts, cropDiagnosisHistory, CropDiagnosisHistory, FarmExpense, farmerFollows, FarmSale, FarmTask, InsertAgronomistReviewRequest, InsertAnnouncement, InsertCommunityPost, InsertCropDiagnosisHistory, InsertFarmExpense, InsertFarmSale, InsertFarmTask, InsertPlot, InsertSensorReading, NotificationDeliveryLog, Plot, SensorReading, signInHistory, SignInHistory, users, plots, sensorReadings, farmTasks, farmExpenses, farmSales, cropCycles, notificationDeliveryLogs } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { fbAddSensorReading, fbCreateAgronomistReviewRequest, fbCreateAnnouncement, fbCreateCommunityPost, fbCreateCropCycle, fbCreateCropDiagnosisHistory, fbCreateUserExpense, fbCreateUserPlot, fbCreateUserSale, fbCreateUserTask, fbGetAdminSummary, fbGetAgronomistReviewRequests, fbGetAllAnnouncements, fbGetCommunityFeed, fbGetCropDiagnosisHistory, fbGetFinanceSummary, fbGetLatestSensorReadings, fbGetOwnedPlot, fbGetPlotByIngestToken, fbGetPublishedAnnouncements, fbGetUserById, fbGetUserByOpenId, fbGetUserCropCycles, fbGetUserExpenses, fbGetUserPlots, fbGetUserSales, fbGetUserTasks, fbMarkAgronomistReviewRead, fbRecordAnnouncementEvent, fbSetTaskStatus, fbUpdateUserAvatar, fbUpdateUserNotificationPreferences, fbUpdateUserProfile, fbUpsertUser } from "./dbFallback";
import { getMemoryStore, getPgSql, pgGetOrUpsertUser, saveMemoryStore } from "./pgStore";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  const url = process.env.DATABASE_URL ?? "";
  if (!_db && url && !url.startsWith("postgres://") && !url.startsWith("postgresql://")) {
    try { _db = drizzle(url); } catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

export async function upsertUser(user: import("../drizzle/schema").InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  try {
    const db = await getDb();
    if (!db) { await fbUpsertUser(user); return; }
    const values: import("../drizzle/schema").InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod", "phoneNumber", "passwordHash"] as const;
    textFields.forEach((field) => { const value = user[field]; if (value !== undefined) { const normalized = value ?? null; values[field] = normalized; updateSet[field] = normalized; } });
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.notificationChannel !== undefined) { values.notificationChannel = user.notificationChannel; updateSet.notificationChannel = user.notificationChannel; }
    if (user.isActive !== undefined) { values.isActive = user.isActive; updateSet.isActive = user.isActive; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; } else if (ENV.ownerOpenId && user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) { console.error("[Database] Failed to upsert user:", error); }
}

export async function upsertPhoneUser(phone: string) {
  const openId = `phone_${createHash("sha256").update(phone).digest("hex").slice(0, 48)}`;
  await upsertUser({ openId, loginMethod: "phone", lastSignedIn: new Date() });
  return { openId, name: "Farmer" };
}

export function hashUserPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyUserPassword(password: string, stored: string) {
  if (!stored) return false;
  if (stored.startsWith("scrypt:")) {
    const [, salt, expectedHex] = stored.split(":");
    if (!salt || !expectedHex) return false;
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  }
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const hash = createHash("sha256").update(`${salt}:${password}`).digest("hex");
  return hash === expected;
}

export function computeAccountOpenId(identifier: string): string {
  const cleanId = identifier.trim().toLowerCase();
  if (cleanId === "demo-farmer") return "usr_demo_farmer_access";
  return `usr_${createHash("sha256").update(cleanId).digest("hex").slice(0, 48)}`;
}

export async function getUserByEmailOrIdentifier(identifier: string) {
  const openId = computeAccountOpenId(identifier);
  const byOpenId = await getUserByOpenId(openId);
  if (byOpenId) return byOpenId;
  const clean = identifier.trim().toLowerCase();
  if (!clean.includes("@")) return undefined;
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(users).where(sql`lower(${users.email}) = ${clean}`).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      SELECT id, open_id AS "openId", name, email, password_hash AS "passwordHash",
             reset_token_hash AS "resetTokenHash", reset_token_expires_at AS "resetTokenExpiresAt",
             is_active AS "isActive", farm_location AS "farmLocation",
             preferred_language AS "preferredLanguage", avatar_url AS "avatarUrl",
             phone_number AS "phoneNumber", notification_channel AS "notificationChannel",
             login_method AS "loginMethod", role, created_at AS "createdAt",
             updated_at AS "updatedAt", last_signed_in AS "lastSignedIn"
      FROM rytha_users WHERE lower(email) = ${clean} LIMIT 1
    `;
    return rows[0] as unknown as import("../drizzle/schema").User | undefined;
  }
  return getMemoryStore().users.find((u) => u.email?.toLowerCase() === clean) as unknown as import("../drizzle/schema").User | undefined;
}

export async function upsertNormalUser(emailOrUsername: string, name: string, password?: string, role?: "user" | "admin") {
  const cleanId = emailOrUsername.trim().toLowerCase();
  const openId = computeAccountOpenId(cleanId);
  const passwordHash = password ? hashUserPassword(password) : undefined;
  await upsertUser({
    openId,
    name: name.trim() || "Farmer",
    email: cleanId.includes("@") ? cleanId : null,
    ...(passwordHash ? { passwordHash } : {}),
    ...(role ? { role } : {}),
    loginMethod: "password",
    lastSignedIn: new Date(),
  });
  return { openId, name: name.trim() || "Farmer" };
}

export async function updateUserPasswordHash(userId: number, newPassword: string) {
  const passwordHash = hashUserPassword(newPassword);
  const db = await getDb();
  if (db) {
    await db.update(users).set({ passwordHash, resetTokenHash: null, resetTokenExpiresAt: null }).where(eq(users.id, userId));
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    await pg`UPDATE rytha_users SET password_hash = ${passwordHash}, reset_token_hash = NULL, reset_token_expires_at = NULL, updated_at = NOW() WHERE id = ${userId}`;
    return true;
  }
  const user = getMemoryStore().users.find((u) => u.id === userId);
  if (!user) return false;
  user.passwordHash = passwordHash;
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  saveMemoryStore();
  return true;
}

export async function setPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date) {
  const db = await getDb();
  if (db) {
    await db.update(users).set({ resetTokenHash: tokenHash, resetTokenExpiresAt: expiresAt }).where(eq(users.id, userId));
    return true;
  }
  const pg = await getPgSql();
  if (pg) {
    await pg`UPDATE rytha_users SET reset_token_hash = ${tokenHash}, reset_token_expires_at = ${expiresAt} WHERE id = ${userId}`;
    return true;
  }
  const user = getMemoryStore().users.find((u) => u.id === userId);
  if (!user) return false;
  user.resetTokenHash = tokenHash;
  user.resetTokenExpiresAt = expiresAt;
  saveMemoryStore();
  return true;
}

export async function bootstrapAdminIfConfigured() {
  if (!ENV.adminEmail || !ENV.adminPassword) return;
  try {
    const existing = await getUserByEmailOrIdentifier(ENV.adminEmail);
    if (!existing) {
      await upsertNormalUser(ENV.adminEmail, "Namma Rytha Admin", ENV.adminPassword, "admin");
    } else if (existing.role !== "admin") {
      const db = await getDb();
      if (db) await db.update(users).set({ role: "admin" }).where(eq(users.id, existing.id));
      const pg = await getPgSql();
      if (pg) await pg`UPDATE rytha_users SET role = 'admin' WHERE id = ${existing.id}`;
      const mem = getMemoryStore().users.find((u) => u.id === existing.id);
      if (mem) { mem.role = "admin"; saveMemoryStore(); }
    }
  } catch (err) {
    console.warn("[Auth] Admin bootstrap skipped:", err);
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return fbGetUserByOpenId(openId);
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}
export async function getUserById(id: number) { const db = await getDb(); if (!db) return fbGetUserById(id); const rows = await db.select().from(users).where(eq(users.id, id)).limit(1); return rows[0]; }
export async function updateUserNotificationPreferences(userId: number, phoneNumber: string | null, notificationChannel: "in_app" | "sms" | "whatsapp") { const db = await getDb(); if (!db) return fbUpdateUserNotificationPreferences(userId, phoneNumber, notificationChannel); const result = await db.update(users).set({ phoneNumber, notificationChannel }).where(eq(users.id, userId)); return Number(result[0].affectedRows ?? 0) > 0; }
export async function updateUserProfile(userId: number, input: { name: string; farmLocation: string; preferredLanguage: string }) { const db = await getDb(); if (!db) return fbUpdateUserProfile(userId, input); await db.update(users).set(input).where(eq(users.id, userId)); return getUserById(userId); }
export async function updateUserAvatar(userId: number, avatarUrl: string) { const db = await getDb(); if (!db) return fbUpdateUserAvatar(userId, avatarUrl); await db.update(users).set({ avatarUrl }).where(eq(users.id, userId)); return getUserById(userId); }
export async function createNotificationDeliveryLog(input: { userId: number; channel: "sms" | "whatsapp"; status: "delivered" | "failed"; recipient: string; message: string }) {
  const db = await getDb();
  if (db) {
    const result = await db.insert(notificationDeliveryLogs).values(input);
    const rows = await db.select().from(notificationDeliveryLogs).where(
      and(eq(notificationDeliveryLogs.id, Number(result[0].insertId)), eq(notificationDeliveryLogs.userId, input.userId)),
    ).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      INSERT INTO rytha_notification_logs (user_id, channel, status, recipient, message)
      VALUES (${input.userId}, ${input.channel}, ${input.status}, ${input.recipient}, ${input.message})
      RETURNING id, user_id AS "userId", channel, status, recipient, message, created_at AS "createdAt"
    `;
    return rows[0] as unknown as NotificationDeliveryLog | undefined;
  }
  const store = getMemoryStore();
  const row = { id: ++store.nextId, ...input, createdAt: new Date().toISOString() };
  store.notificationLogs.unshift(row);
  saveMemoryStore();
  return { ...row, createdAt: new Date(row.createdAt) } as unknown as NotificationDeliveryLog;
}
export async function getUserNotificationDeliveryLogs(userId: number): Promise<NotificationDeliveryLog[]> {
  const db = await getDb();
  if (db) return db.select().from(notificationDeliveryLogs).where(eq(notificationDeliveryLogs.userId, userId)).orderBy(desc(notificationDeliveryLogs.createdAt)).limit(30);
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`SELECT id, user_id AS "userId", channel, status, recipient, message, created_at AS "createdAt" FROM rytha_notification_logs WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 30`;
    return rows as unknown as NotificationDeliveryLog[];
  }
  return getMemoryStore().notificationLogs.filter((l) => l.userId === userId).slice(0, 30).map((l) => ({ ...l, createdAt: new Date(l.createdAt) })) as unknown as NotificationDeliveryLog[];
}
export async function getUserNotificationDeliveryLog(userId: number, id: number): Promise<NotificationDeliveryLog | undefined> {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(notificationDeliveryLogs).where(and(eq(notificationDeliveryLogs.userId, userId), eq(notificationDeliveryLogs.id, id))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`SELECT id, user_id AS "userId", channel, status, recipient, message, created_at AS "createdAt" FROM rytha_notification_logs WHERE user_id = ${userId} AND id = ${id} LIMIT 1`;
    return rows[0] as unknown as NotificationDeliveryLog | undefined;
  }
  const found = getMemoryStore().notificationLogs.find((l) => l.userId === userId && l.id === id);
  return found ? ({ ...found, createdAt: new Date(found.createdAt) } as unknown as NotificationDeliveryLog) : undefined;
}
export async function createSignInHistory(userId: number, method: string) {
  const cleanMethod = method.slice(0, 64);
  const db = await getDb();
  if (db) {
    try {
      const result = await db.insert(signInHistory).values({ userId, method: cleanMethod });
      const rows = await db.select().from(signInHistory).where(and(eq(signInHistory.id, Number(result[0].insertId)), eq(signInHistory.userId, userId))).limit(1);
      return rows[0];
    } catch (error) { console.warn("[Database] Sign-in history could not be recorded", error); return undefined; }
  }
  const pg = await getPgSql();
  if (pg) {
    try {
      const rows = await pg`INSERT INTO rytha_signin_history (user_id, method) VALUES (${userId}, ${cleanMethod}) RETURNING id, user_id AS "userId", method, created_at AS "createdAt"`;
      return rows[0] as unknown as SignInHistory | undefined;
    } catch { return undefined; }
  }
  const store = getMemoryStore();
  const row = { id: ++store.nextId, userId, method: cleanMethod, createdAt: new Date().toISOString() };
  store.signInHistory.unshift(row);
  store.signInHistory = store.signInHistory.slice(0, 200);
  saveMemoryStore();
  return { ...row, createdAt: new Date(row.createdAt) } as unknown as SignInHistory;
}
export async function getUserSignInHistory(userId: number): Promise<SignInHistory[]> {
  const db = await getDb();
  if (db) return db.select().from(signInHistory).where(eq(signInHistory.userId, userId)).orderBy(desc(signInHistory.createdAt)).limit(10);
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`SELECT id, user_id AS "userId", method, created_at AS "createdAt" FROM rytha_signin_history WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 10`;
    return rows as unknown as SignInHistory[];
  }
  return getMemoryStore().signInHistory.filter((s) => s.userId === userId).slice(0, 10).map((s) => ({ ...s, createdAt: new Date(s.createdAt) })) as unknown as SignInHistory[];
}

export async function createAgronomistReviewRequest(request: InsertAgronomistReviewRequest) { const db = await getDb(); if (!db) return fbCreateAgronomistReviewRequest(request); return db.insert(agronomistReviewRequests).values(request); }
export async function getAgronomistReviewRequests(userId: number) { const db = await getDb(); if (!db) return fbGetAgronomistReviewRequests(userId); return db.select().from(agronomistReviewRequests).where(eq(agronomistReviewRequests.userId, userId)).orderBy(desc(agronomistReviewRequests.updatedAt)); }
export async function markAgronomistReviewRead(userId: number, id: number) { const db = await getDb(); if (!db) return fbMarkAgronomistReviewRead(userId, id); await db.update(agronomistReviewRequests).set({ readAt: new Date() }).where(and(eq(agronomistReviewRequests.id, id), eq(agronomistReviewRequests.userId, userId))); return true; }
export async function createCropDiagnosisHistory(entry: InsertCropDiagnosisHistory) { const db = await getDb(); if (!db) return fbCreateCropDiagnosisHistory(entry); await db.insert(cropDiagnosisHistory).values(entry); return true; }
export async function getCropDiagnosisHistory(userId: number, plotName?: string): Promise<CropDiagnosisHistory[]> { const db = await getDb(); if (!db) return fbGetCropDiagnosisHistory(userId, plotName); const rows = await db.select().from(cropDiagnosisHistory).where(eq(cropDiagnosisHistory.userId, userId)).orderBy(desc(cropDiagnosisHistory.createdAt)); return plotName ? rows.filter((row) => row.plotName === plotName) : rows; }

export async function getUserPlots(userId: number): Promise<Plot[]> { const db = await getDb(); if (!db) return fbGetUserPlots(userId); return db.select().from(plots).where(eq(plots.userId, userId)).orderBy(desc(plots.updatedAt)); }
export async function createUserPlot(userId: number, input: Omit<InsertPlot, "userId" | "ingestToken">): Promise<Plot | undefined> { const db = await getDb(); if (!db) return fbCreateUserPlot(userId, input); const result = await db.insert(plots).values({ ...input, userId, ingestToken: randomBytes(32).toString("hex") }); const id = Number(result[0].insertId); const rows = await db.select().from(plots).where(and(eq(plots.id, id), eq(plots.userId, userId))).limit(1); return rows[0]; }
export async function updateUserPlot(userId: number, plotId: number, input: Partial<Omit<InsertPlot, "userId" | "ingestToken">>): Promise<Plot | undefined> {
  const db = await getDb();
  if (db) {
    await db.update(plots).set(input).where(and(eq(plots.id, plotId), eq(plots.userId, userId)));
    const rows = await db.select().from(plots).where(and(eq(plots.id, plotId), eq(plots.userId, userId))).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const existing = await fbGetOwnedPlot(userId, plotId);
    if (!existing) return undefined;
    const rows = await pg`
      UPDATE rytha_plots
      SET name = ${input.name ?? existing.name},
          crop = ${input.crop ?? existing.crop},
          area_acres = ${input.areaAcres ?? existing.areaAcres},
          soil_type = ${input.soilType ?? existing.soilType},
          growth_stage = ${input.growthStage ?? existing.growthStage},
          irrigation_method = ${input.irrigationMethod ?? existing.irrigationMethod ?? "drip"},
          latitude = ${input.latitude !== undefined ? input.latitude : existing.latitude},
          longitude = ${input.longitude !== undefined ? input.longitude : existing.longitude},
          boundary_geojson = ${input.boundaryGeoJson !== undefined ? input.boundaryGeoJson : existing.boundaryGeoJson},
          farm_id = ${input.farmId !== undefined ? input.farmId : existing.farmId},
          updated_at = NOW()
      WHERE id = ${plotId} AND user_id = ${userId}
      RETURNING id, user_id AS "userId", farm_id AS "farmId", name, crop, area_acres::float AS "areaAcres",
                soil_type AS "soilType", growth_stage AS "growthStage", irrigation_method AS "irrigationMethod",
                latitude, longitude, boundary_geojson AS "boundaryGeoJson", ingest_token AS "ingestToken",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return rows[0] as unknown as Plot | undefined;
  }
  const plot = getMemoryStore().plots.find((p) => p.id === plotId && p.userId === userId);
  if (!plot) return undefined;
  Object.assign(plot, input, { updatedAt: new Date().toISOString() });
  saveMemoryStore();
  return { ...plot, createdAt: new Date(plot.createdAt), updatedAt: new Date(plot.updatedAt) } as unknown as Plot;
}
export async function deleteUserPlot(userId: number, plotId: number): Promise<boolean> {
  const db = await getDb();
  if (db) {
    const res = await db.delete(plots).where(and(eq(plots.id, plotId), eq(plots.userId, userId)));
    return Number(res[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`DELETE FROM rytha_plots WHERE id = ${plotId} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const store = getMemoryStore();
  const before = store.plots.length;
  store.plots = store.plots.filter((p) => !(p.id === plotId && p.userId === userId));
  saveMemoryStore();
  return store.plots.length < before;
}
export async function getOwnedPlot(userId: number, plotId: number): Promise<Plot | undefined> { const db = await getDb(); if (!db) return fbGetOwnedPlot(userId, plotId); const rows = await db.select().from(plots).where(and(eq(plots.id, plotId), eq(plots.userId, userId))).limit(1); return rows[0]; }
export async function getPlotByIngestToken(ingestToken: string): Promise<Plot | undefined> { const db = await getDb(); if (!db) return fbGetPlotByIngestToken(ingestToken); const rows = await db.select().from(plots).where(eq(plots.ingestToken, ingestToken)).limit(1); return rows[0]; }

export async function getLatestSensorReadings(userId: number): Promise<SensorReading[]> { const db = await getDb(); if (!db) return fbGetLatestSensorReadings(userId); return db.select().from(sensorReadings).where(eq(sensorReadings.userId, userId)).orderBy(desc(sensorReadings.recordedAt)).limit(50); }
export async function addSensorReading(userId: number, input: Omit<InsertSensorReading, "userId">): Promise<SensorReading | undefined> { const db = await getDb(); if (!db) return fbAddSensorReading(userId, input); const plot = await getOwnedPlot(userId, input.plotId); if (!plot) return undefined; const result = await db.insert(sensorReadings).values({ ...input, userId }); const id = Number(result[0].insertId); const rows = await db.select().from(sensorReadings).where(and(eq(sensorReadings.id, id), eq(sensorReadings.userId, userId))).limit(1); return rows[0]; }
export async function getLatestSensorReadingForPlot(plotId: number): Promise<SensorReading | undefined> {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(sensorReadings).where(eq(sensorReadings.plotId, plotId)).orderBy(desc(sensorReadings.recordedAt)).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`
      SELECT id, user_id AS "userId", plot_id AS "plotId", device_id AS "deviceId", moisture, temperature, humidity,
             water_level AS "waterLevel", soil_ph::float AS "soilPh", battery, source, recorded_at AS "recordedAt"
      FROM rytha_sensor_readings WHERE plot_id = ${plotId} ORDER BY recorded_at DESC LIMIT 1
    `;
    return rows[0] as unknown as SensorReading | undefined;
  }
  const sorted = getMemoryStore().readings.filter((r) => r.plotId === plotId).sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  if (!sorted[0]) return undefined;
  return { ...sorted[0], recordedAt: new Date(sorted[0].recordedAt) } as unknown as SensorReading;
}

export async function getUserTasks(userId: number): Promise<FarmTask[]> { const db = await getDb(); if (!db) return fbGetUserTasks(userId); return db.select().from(farmTasks).where(eq(farmTasks.userId, userId)).orderBy(desc(farmTasks.dueDate)); }
export async function createUserTask(userId: number, input: Omit<InsertFarmTask, "userId">): Promise<FarmTask | undefined> { const db = await getDb(); if (!db) return fbCreateUserTask(userId, input); if (input.plotId && !(await getOwnedPlot(userId, input.plotId))) return undefined; const result = await db.insert(farmTasks).values({ ...input, userId }); const id = Number(result[0].insertId); const rows = await db.select().from(farmTasks).where(and(eq(farmTasks.id, id), eq(farmTasks.userId, userId))).limit(1); return rows[0]; }
export async function setTaskStatus(userId: number, id: number, completed: boolean): Promise<boolean> { const db = await getDb(); if (!db) return fbSetTaskStatus(userId, id, completed); const result = await db.update(farmTasks).set({ status: completed ? "completed" : "pending", completedAt: completed ? new Date() : null }).where(and(eq(farmTasks.id, id), eq(farmTasks.userId, userId))); return Number(result[0].affectedRows ?? 0) > 0; }

export async function getUserExpenses(userId: number): Promise<FarmExpense[]> { const db = await getDb(); if (!db) return fbGetUserExpenses(userId); return db.select().from(farmExpenses).where(eq(farmExpenses.userId, userId)).orderBy(desc(farmExpenses.occurredAt)); }
export async function createUserExpense(userId: number, input: Omit<InsertFarmExpense, "userId">): Promise<FarmExpense | undefined> { const db = await getDb(); if (!db) return fbCreateUserExpense(userId, input); if (input.plotId && !(await getOwnedPlot(userId, input.plotId))) return undefined; const result = await db.insert(farmExpenses).values({ ...input, userId }); const id = Number(result[0].insertId); const rows = await db.select().from(farmExpenses).where(and(eq(farmExpenses.id, id), eq(farmExpenses.userId, userId))).limit(1); return rows[0]; }
export async function deleteUserExpense(userId: number, id: number): Promise<boolean> {
  const db = await getDb();
  if (db) {
    const res = await db.delete(farmExpenses).where(and(eq(farmExpenses.id, id), eq(farmExpenses.userId, userId)));
    return Number(res[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`DELETE FROM rytha_farm_expenses WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const store = getMemoryStore();
  const before = store.expenses.length;
  store.expenses = store.expenses.filter((e) => !(e.id === id && e.userId === userId));
  saveMemoryStore();
  return store.expenses.length < before;
}
export async function getUserSales(userId: number): Promise<FarmSale[]> { const db = await getDb(); if (!db) return fbGetUserSales(userId); return db.select().from(farmSales).where(eq(farmSales.userId, userId)).orderBy(desc(farmSales.soldAt)); }
export async function createUserSale(userId: number, input: Omit<InsertFarmSale, "userId">): Promise<FarmSale | undefined> { const db = await getDb(); if (!db) return fbCreateUserSale(userId, input); if (input.plotId && !(await getOwnedPlot(userId, input.plotId))) return undefined; const result = await db.insert(farmSales).values({ ...input, userId }); const id = Number(result[0].insertId); const rows = await db.select().from(farmSales).where(and(eq(farmSales.id, id), eq(farmSales.userId, userId))).limit(1); return rows[0]; }
export async function deleteUserSale(userId: number, id: number): Promise<boolean> {
  const db = await getDb();
  if (db) {
    const res = await db.delete(farmSales).where(and(eq(farmSales.id, id), eq(farmSales.userId, userId)));
    return Number(res[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`DELETE FROM rytha_farm_sales WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const store = getMemoryStore();
  const before = store.sales.length;
  store.sales = store.sales.filter((s) => !(s.id === id && s.userId === userId));
  saveMemoryStore();
  return store.sales.length < before;
}
export async function getFinanceSummary(userId: number) { const db = await getDb(); if (!db) return fbGetFinanceSummary(userId); const [expenseRows, saleRows] = await Promise.all([db.select({ total: sql<number>`coalesce(sum(${farmExpenses.amount}), 0)` }).from(farmExpenses).where(eq(farmExpenses.userId, userId)), db.select({ total: sql<number>`coalesce(sum(${farmSales.totalAmount}), 0)` }).from(farmSales).where(eq(farmSales.userId, userId))]); const expenses = Number(expenseRows[0]?.total ?? 0); const sales = Number(saleRows[0]?.total ?? 0); return { expenses, sales, profit: sales - expenses }; }

export async function createCropCycle(userId: number, input: { plotId: number; crop: string; sowingDate: Date; expectedHarvestDate: Date }) { const db = await getDb(); if (!db) return fbCreateCropCycle(userId, input); if (!(await getOwnedPlot(userId, input.plotId))) return undefined; const result = await db.insert(cropCycles).values({ ...input, userId }); return Number(result[0].insertId); }
export async function getUserCropCycles(userId: number) { const db = await getDb(); if (!db) return fbGetUserCropCycles(userId); return db.select().from(cropCycles).where(eq(cropCycles.userId, userId)).orderBy(desc(cropCycles.sowingDate)); }
export async function updateCropCycleStatus(userId: number, id: number, status: "planned" | "active" | "harvested", actualYieldQ?: number) {
  const db = await getDb();
  if (db) {
    const res = await db.update(cropCycles).set({ status, ...(status === "harvested" ? { actualHarvestDate: new Date() } : {}), ...(actualYieldQ !== undefined ? { actualYieldQ } : {}) }).where(and(eq(cropCycles.id, id), eq(cropCycles.userId, userId)));
    return Number(res[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`UPDATE rytha_crop_cycles SET status = ${status}, actual_harvest_date = ${status === "harvested" ? new Date() : null}, actual_yield_q = ${actualYieldQ ?? null} WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const cycle = getMemoryStore().cycles.find((c) => c.id === id && c.userId === userId);
  if (!cycle) return false;
  cycle.status = status;
  if (status === "harvested") cycle.actualHarvestDate = new Date().toISOString();
  if (actualYieldQ !== undefined) cycle.actualYieldQ = actualYieldQ;
  saveMemoryStore();
  return true;
}
export async function setCropCycleSchedule(userId: number, id: number, scheduleCronTaskUid: string | null) {
  const db = await getDb();
  if (db) {
    const result = await db.update(cropCycles).set({ scheduleCronTaskUid }).where(and(eq(cropCycles.id, id), eq(cropCycles.userId, userId)));
    return Number(result[0].affectedRows ?? 0) > 0;
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`UPDATE rytha_crop_cycles SET schedule_cron_task_uid = ${scheduleCronTaskUid} WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
    return rows.length > 0;
  }
  const c = getMemoryStore().cycles.find((x) => x.id === id && x.userId === userId);
  if (c) { c.scheduleCronTaskUid = scheduleCronTaskUid; saveMemoryStore(); return true; }
  return false;
}
export async function getCropCycleByScheduleUid(scheduleCronTaskUid: string) {
  const db = await getDb();
  if (db) {
    const rows = await db.select().from(cropCycles).where(eq(cropCycles.scheduleCronTaskUid, scheduleCronTaskUid)).limit(1);
    return rows[0];
  }
  const pg = await getPgSql();
  if (pg) {
    const rows = await pg`SELECT id, user_id AS "userId", plot_id AS "plotId", crop, sowing_date AS "sowingDate", expected_harvest_date AS "expectedHarvestDate", status, schedule_cron_task_uid AS "scheduleCronTaskUid", created_at AS "createdAt" FROM rytha_crop_cycles WHERE schedule_cron_task_uid = ${scheduleCronTaskUid} LIMIT 1`;
    return rows[0];
  }
  return getMemoryStore().cycles.find((x) => x.scheduleCronTaskUid === scheduleCronTaskUid);
}

export async function getAdminSummary() {
  const db = await getDb();
  if (!db) return fbGetAdminSummary();
  const [userRows, plotRows, readingRows, taskRows, reviewRows] = await Promise.all([
    db.select({ value: count() }).from(users),
    db.select({ value: count() }).from(plots),
    db.select({ value: count() }).from(sensorReadings),
    db.select({ value: count() }).from(farmTasks).where(eq(farmTasks.status, "pending")),
    db.select({ value: count() }).from(agronomistReviewRequests).where(eq(agronomistReviewRequests.status, "requested")),
  ]);
  return { users: Number(userRows[0]?.value ?? 0), plots: Number(plotRows[0]?.value ?? 0), sensorReadings: Number(readingRows[0]?.value ?? 0), pendingTasks: Number(taskRows[0]?.value ?? 0), reviewRequests: Number(reviewRows[0]?.value ?? 0) };
}

export async function getPublishedAnnouncements(userId: number) {
  const db = await getDb();
  if (!db) return fbGetPublishedAnnouncements(userId);
  const [user, userPlots, rows] = await Promise.all([
    getUserById(userId),
    getUserPlots(userId),
    db.select().from(announcements).where(and(eq(announcements.status, "published"), sql`${announcements.publishAt} <= UTC_TIMESTAMP()`, sql`(${announcements.expireAt} IS NULL OR ${announcements.expireAt} > UTC_TIMESTAMP())`)).orderBy(desc(announcements.publishAt)),
  ]);
  const crops = new Set(userPlots.map((plot) => plot.crop.trim().toLowerCase()));
  const location = user?.farmLocation?.trim().toLowerCase() ?? "";
  const language = user?.preferredLanguage === "Kannada" || user?.preferredLanguage === "Hindi" ? user.preferredLanguage : null;
  const translations = language && rows.length ? await db.select().from(announcementTranslations).where(and(eq(announcementTranslations.language, language), sql`${announcementTranslations.announcementId} IN (${sql.join(rows.map((row) => sql`${row.id}`), sql`, `)})`)) : [];
  const translationMap = new Map(translations.map((translation) => [translation.announcementId, translation]));
  return rows.filter((row) => {
    const cropMatches = !row.targetCrop || crops.has(row.targetCrop.trim().toLowerCase());
    const locationMatches = !row.targetLocation || location.includes(row.targetLocation.trim().toLowerCase());
    return cropMatches && locationMatches;
  }).map((row) => ({ ...row, ...(translationMap.get(row.id) ? { title: translationMap.get(row.id)!.title, message: translationMap.get(row.id)!.message, ctaLabel: translationMap.get(row.id)!.ctaLabel } : {}) }));
}

export async function getAllAnnouncements() {
  const db = await getDb();
  if (!db) return fbGetAllAnnouncements();
  const [rows, translations, events] = await Promise.all([
    db.select().from(announcements).orderBy(desc(announcements.updatedAt)),
    db.select().from(announcementTranslations),
    db.select({ announcementId: announcementEvents.announcementId, eventType: announcementEvents.eventType, total: count() }).from(announcementEvents).groupBy(announcementEvents.announcementId, announcementEvents.eventType),
  ]);
  return rows.map((row) => ({ ...row, translations: translations.filter((translation) => translation.announcementId === row.id), viewCount: Number(events.find((event) => event.announcementId === row.id && event.eventType === "view")?.total ?? 0), ctaClickCount: Number(events.find((event) => event.announcementId === row.id && event.eventType === "cta_click")?.total ?? 0) }));
}

export async function getAnnouncementAnalytics(filters: { startDate?: Date; endDate?: Date; crop?: string; location?: string }) {
  const db = await getDb();
  if (!db) {
    const list = await fbGetAllAnnouncements();
    const rows = (list as Array<{ id: number; title: string; status: string; targetCrop: string | null; targetLocation: string | null; publishAt: Date; viewCount?: number; ctaClickCount?: number }>).map((r) => ({ id: r.id, title: r.title, status: r.status, targetCrop: r.targetCrop, targetLocation: r.targetLocation, publishAt: r.publishAt, viewCount: r.viewCount ?? 0, ctaClickCount: r.ctaClickCount ?? 0 }));
    return { rows, totals: { views: rows.reduce((s, r) => s + r.viewCount, 0), ctaClicks: rows.reduce((s, r) => s + r.ctaClickCount, 0), announcements: rows.length } };
  }
  const conditions = [];
  if (filters.crop) conditions.push(sql`(${announcements.targetCrop} IS NULL OR lower(${announcements.targetCrop}) = lower(${filters.crop}))`);
  if (filters.location) conditions.push(sql`(${announcements.targetLocation} IS NULL OR lower(${announcements.targetLocation}) LIKE lower(${`%${filters.location}%`}))`);
  const matching = await db.select().from(announcements).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(announcements.updatedAt));
  if (!matching.length) return { rows: [], totals: { views: 0, ctaClicks: 0, announcements: 0 } };
  const eventConditions = [sql`${announcementEvents.announcementId} IN (${sql.join(matching.map((row) => sql`${row.id}`), sql`, `)})`];
  if (filters.startDate) eventConditions.push(sql`${announcementEvents.createdAt} >= ${filters.startDate}`);
  if (filters.endDate) eventConditions.push(sql`${announcementEvents.createdAt} < ${filters.endDate}`);
  const events = await db.select({ announcementId: announcementEvents.announcementId, eventType: announcementEvents.eventType, total: count() }).from(announcementEvents).where(and(...eventConditions)).groupBy(announcementEvents.announcementId, announcementEvents.eventType);
  const rows = matching.map((row) => ({ id: row.id, title: row.title, status: row.status, targetCrop: row.targetCrop, targetLocation: row.targetLocation, publishAt: row.publishAt, viewCount: Number(events.find((event) => event.announcementId === row.id && event.eventType === "view")?.total ?? 0), ctaClickCount: Number(events.find((event) => event.announcementId === row.id && event.eventType === "cta_click")?.total ?? 0) }));
  return { rows, totals: { views: rows.reduce((sum, row) => sum + row.viewCount, 0), ctaClicks: rows.reduce((sum, row) => sum + row.ctaClickCount, 0), announcements: rows.length } };
}

type AnnouncementTranslationInput = { language: "Kannada" | "Hindi"; title: string; message: string; ctaLabel: string };

export async function createAnnouncement(input: InsertAnnouncement, translations: AnnouncementTranslationInput[] = []) {
  const db = await getDb();
  if (!db) return fbCreateAnnouncement(input, translations);
  const result = await db.insert(announcements).values(input);
  const id = Number(result[0].insertId);
  if (translations.length) await db.insert(announcementTranslations).values(translations.map((translation) => ({ ...translation, announcementId: id })));
  const rows = await db.select().from(announcements).where(eq(announcements.id, id)).limit(1);
  return rows[0];
}

export async function updateAnnouncement(id: number, input: Partial<Omit<InsertAnnouncement, "createdBy">>, translations: AnnouncementTranslationInput[] = []) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      await pg`UPDATE rytha_announcements SET title = COALESCE(${input.title ?? null}, title), message = COALESCE(${input.message ?? null}, message), cta_label = COALESCE(${input.ctaLabel ?? null}, cta_label), target_view = COALESCE(${input.targetView ?? null}, target_view), tone = COALESCE(${input.tone ?? null}, tone), status = COALESCE(${input.status ?? null}, status), target_crop = ${input.targetCrop ?? null}, target_location = ${input.targetLocation ?? null}, updated_at = NOW() WHERE id = ${id}`;
      const rows = await pg`SELECT * FROM rytha_announcements WHERE id = ${id} LIMIT 1`;
      return rows[0];
    }
    const target = getMemoryStore().announcements.find((a) => a.id === id);
    if (!target) return undefined;
    Object.assign(target, input, { translations, updatedAt: new Date().toISOString() });
    saveMemoryStore();
    return target;
  }
  await db.update(announcements).set(input).where(eq(announcements.id, id));
  for (const translation of translations) {
    await db.insert(announcementTranslations).values({ ...translation, announcementId: id }).onDuplicateKeyUpdate({ set: { title: translation.title, message: translation.message, ctaLabel: translation.ctaLabel } });
  }
  const rows = await db.select().from(announcements).where(eq(announcements.id, id)).limit(1);
  return rows[0];
}

export async function recordAnnouncementEvent(userId: number, announcementId: number, eventType: "view" | "cta_click") {
  const db = await getDb();
  if (!db) return fbRecordAnnouncementEvent(announcementId, eventType);
  const exists = await db.select({ id: announcements.id }).from(announcements).where(eq(announcements.id, announcementId)).limit(1);
  if (!exists.length) return false;
  await db.insert(announcementEvents).values({ userId, announcementId, eventType });
  return true;
}

export async function updateAnnouncementStatus(id: number, status: "draft" | "published" | "archived") {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      const rows = await pg`UPDATE rytha_announcements SET status = ${status}, updated_at = NOW() WHERE id = ${id} RETURNING *`;
      return rows[0];
    }
    const target = getMemoryStore().announcements.find((a) => a.id === id);
    if (!target) return undefined;
    target.status = status;
    saveMemoryStore();
    return target;
  }
  await db.update(announcements).set({ status }).where(eq(announcements.id, id));
  const rows = await db.select().from(announcements).where(eq(announcements.id, id)).limit(1);
  return rows[0];
}

export async function deleteAnnouncement(id: number) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      const rows = await pg`DELETE FROM rytha_announcements WHERE id = ${id} RETURNING id`;
      return rows.length > 0;
    }
    const store = getMemoryStore();
    const before = store.announcements.length;
    store.announcements = store.announcements.filter((a) => a.id !== id);
    saveMemoryStore();
    return store.announcements.length < before;
  }
  const result = await db.delete(announcements).where(eq(announcements.id, id));
  return Number(result[0].affectedRows ?? 0) > 0;
}

export async function getCommunityFeed(userId: number, kind?: "post" | "reel") {
  const db = await getDb();
  if (!db) return fbGetCommunityFeed(userId, kind);
  const whereClause = kind
    ? and(eq(communityPosts.kind, kind), ne(communityPosts.moderationStatus, "removed"))
    : ne(communityPosts.moderationStatus, "removed");
  const rows = await db
    .select({ post: communityPosts, authorName: users.name, authorAvatarUrl: users.avatarUrl })
    .from(communityPosts)
    .innerJoin(users, eq(communityPosts.userId, users.id))
    .where(whereClause)
    .orderBy(desc(communityPosts.createdAt))
    .limit(50);
  return Promise.all(rows.map(async ({ post, authorName, authorAvatarUrl }) => {
    const [likeRows, commentRows, likedRows, followRows] = await Promise.all([
      db.select({ value: count() }).from(communityPostLikes).where(eq(communityPostLikes.postId, post.id)),
      db.select({ value: count() }).from(communityComments).where(eq(communityComments.postId, post.id)),
      db.select({ id: communityPostLikes.id }).from(communityPostLikes).where(and(eq(communityPostLikes.postId, post.id), eq(communityPostLikes.userId, userId))).limit(1),
      db.select({ id: farmerFollows.id }).from(farmerFollows).where(and(eq(farmerFollows.followerId, userId), eq(farmerFollows.followingId, post.userId))).limit(1),
    ]);
    return { ...post, authorName: authorName || "Farmer", authorAvatarUrl, likeCount: Number(likeRows[0]?.value ?? 0), commentCount: Number(commentRows[0]?.value ?? 0), likedByMe: likedRows.length > 0, followingAuthor: followRows.length > 0 };
  }));
}

export async function createCommunityPost(input: InsertCommunityPost) {
  const db = await getDb();
  if (!db) return fbCreateCommunityPost(input);
  const result = await db.insert(communityPosts).values(input);
  const rows = await db.select().from(communityPosts).where(and(eq(communityPosts.id, Number(result[0].insertId)), eq(communityPosts.userId, input.userId))).limit(1);
  return rows[0];
}

export async function getCommunityPost(id: number) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      const rows = await pg`SELECT id, user_id AS "userId", kind, post_type AS "postType", crop_tag AS "cropTag", media_type AS "mediaType", media_url AS "mediaUrl", media_key AS "mediaKey", caption, moderation_status AS "moderationStatus", created_at AS "createdAt" FROM rytha_community_posts WHERE id = ${id} LIMIT 1`;
      return rows[0];
    }
    return getMemoryStore().communityPosts.find((p) => p.id === id);
  }
  const rows = await db.select().from(communityPosts).where(eq(communityPosts.id, id)).limit(1);
  return rows[0];
}

export async function toggleCommunityLike(userId: number, postId: number) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      const existing = await pg`SELECT id FROM rytha_community_likes WHERE user_id = ${userId} AND post_id = ${postId} LIMIT 1`;
      if (existing[0]) {
        await pg`DELETE FROM rytha_community_likes WHERE id = ${existing[0].id}`;
        return { liked: false };
      }
      await pg`INSERT INTO rytha_community_likes (user_id, post_id) VALUES (${userId}, ${postId})`;
      return { liked: true };
    }
    const post = getMemoryStore().communityPosts.find((p) => p.id === postId);
    if (!post) return { liked: false };
    const idx = post.likedUserIds.indexOf(userId);
    if (idx >= 0) { post.likedUserIds.splice(idx, 1); saveMemoryStore(); return { liked: false }; }
    post.likedUserIds.push(userId); saveMemoryStore(); return { liked: true };
  }
  const existing = await db.select({ id: communityPostLikes.id }).from(communityPostLikes).where(and(eq(communityPostLikes.userId, userId), eq(communityPostLikes.postId, postId))).limit(1);
  if (existing[0]) { await db.delete(communityPostLikes).where(eq(communityPostLikes.id, existing[0].id)); return { liked: false }; }
  await db.insert(communityPostLikes).values({ userId, postId });
  return { liked: true };
}

export async function getCommunityComments(postId: number) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      return pg`SELECT c.id, c.post_id AS "postId", c.body, c.created_at AS "createdAt", COALESCE(u.name, 'Farmer') AS "authorName", u.avatar_url AS "authorAvatarUrl" FROM rytha_community_comments c LEFT JOIN rytha_users u ON u.id = c.user_id WHERE c.post_id = ${postId} ORDER BY c.created_at DESC LIMIT 50`;
    }
    return getMemoryStore().communityComments.filter((c) => c.postId === postId).map((c) => ({ id: c.id, postId: c.postId, body: c.body, createdAt: new Date(c.createdAt), authorName: c.authorName, authorAvatarUrl: null }));
  }
  return db.select({ id: communityComments.id, postId: communityComments.postId, body: communityComments.body, createdAt: communityComments.createdAt, authorName: users.name, authorAvatarUrl: users.avatarUrl }).from(communityComments).innerJoin(users, eq(communityComments.userId, users.id)).where(eq(communityComments.postId, postId)).orderBy(desc(communityComments.createdAt)).limit(50);
}

export async function addCommunityComment(userId: number, postId: number, body: string) {
  const db = await getDb();
  if (!db) {
    const pg = await getPgSql();
    if (pg) {
      const rows = await pg`INSERT INTO rytha_community_comments (user_id, post_id, body) VALUES (${userId}, ${postId}, ${body}) RETURNING id, post_id AS "postId", user_id AS "userId", body, created_at AS "createdAt"`;
      return rows[0];
    }
    const store = getMemoryStore();
    const user = store.users.find((u) => u.id === userId);
    const row = { id: ++store.nextId, postId, userId, authorName: user?.name || "Farmer", body, createdAt: new Date().toISOString() };
    store.communityComments.unshift(row);
    saveMemoryStore();
    return row;
  }
  const result = await db.insert(communityComments).values({ userId, postId, body });
  const rows = await db.select().from(communityComments).where(and(eq(communityComments.id, Number(result[0].insertId)), eq(communityComments.userId, userId))).limit(1);
  return rows[0];
}
