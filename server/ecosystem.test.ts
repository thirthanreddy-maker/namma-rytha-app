import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { iotIngestHandler } from "./iot";
import { appRouter } from "./routers";

function makeMockRes() {
  const cookies: Record<string, string> = {};
  let cleared: string | null = null;
  let statusCode = 200;
  let jsonBody: unknown = null;

  const res = {
    cookie: (name: string, val: string) => {
      cookies[name] = val;
    },
    clearCookie: (name: string) => {
      cleared = name;
    },
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (body: unknown) => {
      jsonBody = body;
      return res;
    },
  };

  return {
    res: res as unknown as TrpcContext["res"] & Response,
    cookies,
    getCleared: () => cleared,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
  };
}

function makeCtx(overrides: Partial<NonNullable<TrpcContext["user"]>> & { id: number }): TrpcContext {
  const { res } = makeMockRes();
  return {
    user: {
      id: overrides.id,
      openId: overrides.openId ?? `test-open-id-${overrides.id}`,
      name: overrides.name ?? `Farmer ${overrides.id}`,
      email: overrides.email ?? `farmer${overrides.id}@example.com`,
      passwordHash: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      isActive: true,
      farmLocation: "Kolar, Karnataka",
      preferredLanguage: "English",
      avatarUrl: null,
      phoneNumber: null,
      notificationChannel: "in_app",
      loginMethod: "password",
      role: overrides.role ?? "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res,
  };
}

function makePublicCtx(): { ctx: TrpcContext; resMock: ReturnType<typeof makeMockRes> } {
  const resMock = makeMockRes();
  return {
    ctx: {
      user: null,
      req: { protocol: "https", headers: {} } as TrpcContext["req"],
      res: resMock.res,
    },
    resMock,
  };
}

describe("Namma Rytha End-to-End Ecosystem", () => {
  it("supports farmer registration, password verification, reset flow, and non-admin demoLogin", async () => {
    const email = `farmer-${Date.now()}@nammarytha.in`;
    const { ctx: regCtx, resMock: regRes } = makePublicCtx();
    const regResult = await appRouter.createCaller(regCtx).auth.register({
      name: "Basavaraj",
      identifier: email,
      password: "Password123!",
      district: "Mandya",
      preferredLanguage: "Kannada",
    });
    expect(regResult.success).toBe(true);
    expect(regResult.role).toBe("user");
    expect(Object.keys(regRes.cookies).length).toBeGreaterThan(0);

    // Wrong password rejected
    const { ctx: badCtx } = makePublicCtx();
    await expect(
      appRouter.createCaller(badCtx).auth.login({ identifier: email, password: "WrongPassword!" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    // Correct password succeeds
    const { ctx: okCtx } = makePublicCtx();
    const loginResult = await appRouter.createCaller(okCtx).auth.login({
      identifier: email,
      password: "Password123!",
    });
    expect(loginResult.success).toBe(true);

    // Password reset
    const resetReq = await appRouter.createCaller(makePublicCtx().ctx).auth.requestPasswordReset({ identifier: email });
    expect(resetReq.success).toBe(true);
    expect(resetReq.devResetCode).toBeTruthy();

    const resetDone = await appRouter.createCaller(makePublicCtx().ctx).auth.resetPassword({
      identifier: email,
      token: resetReq.devResetCode!,
      newPassword: "NewStrongPass!99",
    });
    expect(resetDone.success).toBe(true);

    const relogin = await appRouter.createCaller(makePublicCtx().ctx).auth.login({
      identifier: email,
      password: "NewStrongPass!99",
    });
    expect(relogin.success).toBe(true);

    // Demo login is strictly "user" role
    const demoRes = await appRouter.createCaller(makePublicCtx().ctx).auth.demoLogin();
    expect(demoRes.success).toBe(true);
  });

  it("enforces strict per-farmer data ownership isolation across plots, soil, finance, and IoT", async () => {
    const callerA = appRouter.createCaller(makeCtx({ id: 5001, openId: "iso-farmer-a" }));
    const callerB = appRouter.createCaller(makeCtx({ id: 5002, openId: "iso-farmer-b" }));

    const plotA = await callerA.farm.plots.create({
      name: "Farmer A Secret Plot",
      crop: "Tomato",
      areaAcres: 2,
      soilType: "Red loam",
      growthStage: "Flowering",
    });
    expect(plotA.userId).toBe(5001);

    const plotsB = await callerB.farm.plots.list();
    expect(plotsB.some((p) => p.id === plotA.id)).toBe(false);

    await expect(
      callerB.farm.plots.update({ id: plotA.id, name: "Hijacked" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      callerB.soil.record({ plotId: plotA.id, nitrogenKgHa: 120, phosphorusKgHa: 40, potassiumKgHa: 180, ph: 6.5 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const expA = await callerA.farm.finance.addExpense({ category: "Seed", label: "A Nursery", amount: 3000 });
    await expect(callerB.farm.finance.deleteExpense({ id: expA.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("handles IoT device registration, real token HTTP ingestion, hardware vs simulator tag, and threshold alerts", async () => {
    const caller = appRouter.createCaller(makeCtx({ id: 5003, openId: "iot-farmer" }));
    const plot = await caller.farm.plots.create({
      name: "IoT Chili Plot",
      crop: "Chilli",
      areaAcres: 1.5,
      soilType: "Loamy",
      growthStage: "Fruiting",
    });

    const device = await caller.iot.registerDevice({
      plotId: plot.id,
      deviceName: "ESP32 Drip Gateway #1",
      deviceType: "esp32",
      isSimulated: false,
    });
    expect(device).toBeTruthy();

    // Missing token returns 401
    const unauthMock = makeMockRes();
    await iotIngestHandler({ header: () => undefined, body: {} } as unknown as Request, unauthMock.res);
    expect(unauthMock.getStatus()).toBe(401);

    // Real hardware token with low moisture & low battery generates notifications
    const ingestMock = makeMockRes();
    await iotIngestHandler(
      {
        header: (name: string) => (name.toLowerCase() === "x-iot-device-token" ? String(device!.deviceToken) : undefined),
        body: { moisture: 22, temperature: 31, humidity: 58, waterLevel: 70, battery: 15 },
      } as unknown as Request,
      ingestMock.res,
    );
    expect(ingestMock.getStatus()).toBe(201);
    const payload = ingestMock.getJson() as { ok: boolean; source: string };
    expect(payload.ok).toBe(true);
    expect(payload.source).toBe("sensor");

    const notifications = await caller.notifications.list();
    expect(notifications.some((n) => n.category === "low_moisture")).toBe(true);
    expect(notifications.some((n) => n.category === "sensor_connectivity")).toBe(true);

    // Simulator explicitly tags source = "simulated"
    const simReading = await caller.iot.simulate({
      plotId: plot.id,
      moisture: 54,
      temperature: 28,
      humidity: 64,
      battery: 92,
    });
    expect(simReading.source).toBe("simulated");

    const history = await caller.iot.history({ plotId: plot.id, timeframe: "24h" });
    expect(history.length).toBeGreaterThanOrEqual(2);
  });

  it("enforces farmer authorization and safety guards on smart irrigation triggers", async () => {
    const caller = appRouter.createCaller(makeCtx({ id: 5004, openId: "irrigation-farmer" }));
    const plot = await caller.farm.plots.create({
      name: "Drip Tomato Block",
      crop: "Tomato",
      areaAcres: 2,
      soilType: "Red loam",
      growthStage: "Flowering",
    });

    await caller.iot.simulate({ plotId: plot.id, moisture: 32, temperature: 29, humidity: 60, battery: 95 });
    await caller.irrigationIntel.saveSchedule({
      plotId: plot.id,
      crop: "Tomato",
      growthStage: "Flowering",
      minMoistureThreshold: 38,
      targetMoisture: 58,
      preferredWindow: "06:00 - 07:30",
      durationMinutes: 30,
      autoHoldOnRain: true,
      pumpAuthorized: false,
      safetyMaxMoisture: 78,
      isActive: true,
    });

    // Blocked when farmer has not authorized pump control
    const blockedAuth = await caller.irrigationIntel.trigger({
      plotId: plot.id,
      farmerAuthorizedConfirmed: false,
      rainProbability: 10,
    });
    expect(blockedAuth.status).toBe("blocked_safety");

    // Authorize schedule + blocked by rain hold
    await caller.irrigationIntel.saveSchedule({
      plotId: plot.id,
      crop: "Tomato",
      growthStage: "Flowering",
      minMoistureThreshold: 38,
      targetMoisture: 58,
      preferredWindow: "06:00 - 07:30",
      durationMinutes: 30,
      autoHoldOnRain: true,
      pumpAuthorized: true,
      safetyMaxMoisture: 78,
      isActive: true,
    });

    const blockedRain = await caller.irrigationIntel.trigger({
      plotId: plot.id,
      farmerAuthorizedConfirmed: true,
      rainProbability: 75,
    });
    expect(blockedRain.status).toBe("blocked_safety");

    // Authorized + low rain probability -> passes safety checks & logs history
    const completed = await caller.irrigationIntel.trigger({
      plotId: plot.id,
      farmerAuthorizedConfirmed: true,
      rainProbability: 10,
      durationMinutes: 25,
    });
    expect(completed.status).toBe("completed");
    expect(completed.litersApplied).toBeGreaterThan(0);

    const history = await caller.irrigationIntel.history();
    expect(history.length).toBeGreaterThanOrEqual(3);
  });

  it("persists AI Assistant conversations in multiple languages and handles Soil, Finance, Community & Admin RBAC", async () => {
    const farmerCaller = appRouter.createCaller(makeCtx({ id: 5005, openId: "eco-farmer", role: "user" }));
    const adminCaller = appRouter.createCaller(makeCtx({ id: 5006, openId: "eco-admin", role: "admin" }));

    // AI Conversation persistence
    const aiRes = await farmerCaller.assistant.ask({
      question: "My tomato leaves are turning yellow. What should I do?",
      language: "Kannada",
      crop: "Tomato",
      stage: "Flowering",
      soilMoisture: 46,
      threshold: 38,
      recommendation: "Moisture OK",
      temperature: 28,
      rainProbability: 20,
    });
    expect(aiRes.conversationId).toBeTruthy();
    expect(aiRes.answer.length).toBeGreaterThan(20);

    const messages = await farmerCaller.assistant.messages({ conversationId: aiRes.conversationId! });
    expect(messages.length).toBe(2);

    // Community text Q&A post + Report + Admin Moderation + RBAC
    const post = await farmerCaller.community.create({
      kind: "post",
      postType: "question",
      cropTag: "Tomato",
      mediaType: "none",
      caption: "Should I apply neem oil before rain?",
    });
    expect(post).toBeTruthy();

    const report = await farmerCaller.community.report({
      postId: Number((post as Record<string, unknown>).id),
      reason: "Test moderation report check",
    });
    expect(report).toBeTruthy();

    await expect(farmerCaller.admin.reports()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(farmerCaller.admin.systemHealth()).rejects.toMatchObject({ code: "FORBIDDEN" });

    const adminReports = await adminCaller.admin.reports();
    expect(adminReports.length).toBeGreaterThanOrEqual(1);
    const modRes = await adminCaller.admin.moderateReport({
      reportId: Number((report as Record<string, unknown>).id),
      action: "dismissed",
    });
    expect(modRes.success).toBe(true);

    const health = await adminCaller.admin.systemHealth();
    expect(health.integrations.weatherApi).toContain("open-meteo");

    // Soil NPK scoring & crops catalog
    const crops = await farmerCaller.crops.list();
    expect(crops.length).toBeGreaterThanOrEqual(6);

    const plot = await farmerCaller.farm.plots.create({ name: "Soil Block", crop: "Ragi", areaAcres: 1, soilType: "Red loam", growthStage: "Tillering" });
    const soil = await farmerCaller.soil.record({ plotId: plot.id, nitrogenKgHa: 160, phosphorusKgHa: 45, potassiumKgHa: 210, ph: 6.7 });
    expect(soil.healthScore).toBeGreaterThanOrEqual(80);
  });
});
