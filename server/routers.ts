import { createHash } from "node:crypto";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { createHeartbeatJob } from "./_core/heartbeat";
import { sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { transcribeAudio } from "./_core/voiceTranscription";
import {
  addCommunityComment,
  addSensorReading,
  computeAccountOpenId,
  createAgronomistReviewRequest,
  createAnnouncement,
  createCommunityPost,
  createCropCycle,
  createCropDiagnosisHistory,
  createNotificationDeliveryLog,
  createSignInHistory,
  createUserExpense,
  createUserPlot,
  createUserSale,
  createUserTask,
  deleteAnnouncement,
  deleteUserExpense,
  deleteUserPlot,
  deleteUserSale,
  getAdminSummary,
  getAgronomistReviewRequests,
  getAllAnnouncements,
  getAnnouncementAnalytics,
  getCommunityComments,
  getCommunityFeed,
  getCommunityPost,
  getCropDiagnosisHistory,
  getDb,
  getFinanceSummary,
  getLatestSensorReadings,
  getPublishedAnnouncements,
  getUserByEmailOrIdentifier,
  getUserByOpenId,
  getUserCropCycles,
  getUserExpenses,
  getUserNotificationDeliveryLog,
  getUserNotificationDeliveryLogs,
  getUserPlots,
  getUserSales,
  getUserSignInHistory,
  getUserTasks,
  markAgronomistReviewRead,
  recordAnnouncementEvent,
  setCropCycleSchedule,
  setPasswordResetToken,
  setTaskStatus,
  toggleCommunityLike,
  updateAnnouncement,
  updateAnnouncementStatus,
  updateCropCycleStatus,
  updateUserAvatar,
  updateUserNotificationPreferences,
  updateUserPasswordHash,
  updateUserPlot,
  updateUserProfile,
  upsertNormalUser,
  upsertPhoneUser,
  verifyUserPassword,
} from "./db";
import {
  appendAiMessage,
  createAiConversation,
  createCropCatalogItem,
  createIotDevice,
  createNotification,
  createSoilReading,
  createUserFarm,
  deleteUserFarm,
  getAiConversationMessages,
  getFarmerProfile,
  getPlotSensorHistory,
  listAiConversations,
  listAllIotDevicesAdmin,
  listAllReviewsAdmin,
  listAllUsersAdmin,
  listAuditLogsAdmin,
  listCommunityReportsAdmin,
  listCropRecommendations,
  listCropsCatalog,
  listIrrigationHistory,
  listIrrigationSchedules,
  listUserFarms,
  listUserIotDevices,
  listUserNotifications,
  listUserSoilReadings,
  markIotDeviceSeen,
  markNotificationRead,
  moderateCommunityReportAdmin,
  recordAuditLog,
  replyAgronomistReviewAdmin,
  reportCommunityPost,
  rotateIotDeviceToken,
  saveCropRecommendation,
  saveWeatherSnapshot,
  toggleFarmerFollow,
  triggerAuthorizedIrrigation,
  updateUserAdminStatus,
  upsertFarmerProfile,
  upsertIrrigationSchedule,
} from "./ecosystemStore";
import { resolveCropProfile } from "./engines/agronomyData";
import { generateAssistantReply, hasConfiguredLLM, runCropDiagnosisAI } from "./engines/aiEngine";
import {
  analyzeCropFailure,
  buildSatellitePlotInsights,
  compareCropsAndRecommendSwitch,
  computeDiseaseRiskForecast,
  computeWaterBudgetPlan,
  evaluateMandiOffer,
  runDigitalTwinSimulation,
} from "./engines/farmCalculators";
import { buildSeasonalFinancialForecast, detectFarmAnomalies, recommendCropRotation } from "./engines/farmCalculators2";
import { reverseGeocodeCoordinates } from "./engines/locationEngine";
import { fetchOpenMeteoForecast } from "./engines/weatherService";
import { getMarketPrices } from "./market";
import { sendFarmerAlert } from "./notifications";
import {
  addTraceabilityEvent,
  corroborateRegionalIntel,
  createAnomalyEvent,
  createBulkPurchaseRequest,
  createCooperative,
  createFarmMemory,
  createHarvestBatch,
  createRegionalIntelReport,
  createWasteInquiry,
  createWasteListing,
  deleteFarmMemory,
  getFarmTodayActions,
  getPgSql,
  getUserCooperatives,
  joinCooperative,
  listAnomalyEvents,
  listBulkPurchaseRequests,
  listCooperatives,
  listCropFailureAnalyses,
  listDigitalTwinScenarios,
  listFarmMemory,
  listHarvestBatches,
  listMandiOffers,
  listProfitPlans,
  listRegionalIntelReports,
  listTreatmentLogs,
  listWasteExchange,
  listWaterUsageLogs,
  logWaterUsage,
  markTodayActionDone,
  resolveAnomalyEvent,
  saveCropFailureAnalysis,
  saveDigitalTwinScenario,
  saveMandiOffer,
  saveProfitPlan,
  updateFarmMemory,
  updateWasteListingStatus,
  verifyRegionalIntelByAdmin,
  addTreatmentLog,
} from "./pgStore";
import { checkPhoneOtp, normalizePhone, sendPhoneOtp } from "./phoneOtp";
import { emitRealtimeEvent, getRealtimeStats } from "./realtime";
import { getOtpLimiter } from "./redis";
import { getSchedulerStatus } from "./scheduler";
import { storagePut } from "./storage";

const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Administrator access is required." });
  }
  return next();
});

const cropDiagnosisInput = z.object({
  imageDataUrl: z.string().regex(/^data:image\/(jpeg|jpg|png|webp);base64,/, "Only JPEG, PNG, or WebP images are supported"),
  crop: z.string().min(1).max(80),
  plotName: z.string().min(1).max(120).default("Plot A · Tomato"),
  symptoms: z.string().max(800).optional(),
  language: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]).default("English"),
  visualHints: z.object({ greenPct: z.number(), yellowPct: z.number(), brownSpotPct: z.number() }).optional(),
});

export const appRouter = router({
  system: systemRouter,

  admin: router({
    summary: adminProcedure.query(() => getAdminSummary()),
    users: adminProcedure.query(() => listAllUsersAdmin()),
    setUserStatus: adminProcedure
      .input(z.object({ userId: z.number().int().positive(), isActive: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        if (input.userId === ctx.user.id && !input.isActive) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot deactivate your own active admin account." });
        }
        await updateUserAdminStatus(ctx.user.id, input.userId, { isActive: input.isActive });
        return { success: true as const };
      }),
    setUserRole: adminProcedure
      .input(z.object({ userId: z.number().int().positive(), role: z.enum(["user", "admin"]) }))
      .mutation(async ({ ctx, input }) => {
        if (input.userId === ctx.user.id && input.role !== "admin") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot demote your own admin role." });
        }
        await updateUserAdminStatus(ctx.user.id, input.userId, { role: input.role });
        return { success: true as const };
      }),
    devices: adminProcedure.query(() => listAllIotDevicesAdmin()),
    reports: adminProcedure.query(() => listCommunityReportsAdmin()),
    moderateReport: adminProcedure
      .input(z.object({ reportId: z.number().int().positive(), action: z.enum(["dismissed", "removed"]) }))
      .mutation(async ({ ctx, input }) => {
        const ok = await moderateCommunityReportAdmin(ctx.user.id, input.reportId, input.action);
        if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Report not found." });
        return { success: true as const };
      }),
    reviews: adminProcedure.query(() => listAllReviewsAdmin()),
    replyReview: adminProcedure
      .input(z.object({ reviewId: z.number().int().positive(), reply: z.string().trim().min(3).max(1500) }))
      .mutation(async ({ ctx, input }) => {
        const review = await replyAgronomistReviewAdmin(ctx.user.id, input.reviewId, input.reply);
        if (!review) throw new TRPCError({ code: "NOT_FOUND", message: "Review request not found." });
        const targetUserId = Number((review as Record<string, unknown>).userId);
        if (targetUserId) {
          const note = await createNotification({
            userId: targetUserId,
            category: "disease",
            severity: "info",
            title: "Agronomist replied to your crop check",
            message: input.reply.slice(0, 180),
            actionView: "Diagnose crop",
          });
          emitRealtimeEvent(targetUserId, "notification:new", { notification: note });
        }
        return review;
      }),
    auditLogs: adminProcedure.query(() => listAuditLogsAdmin()),
    systemHealth: adminProcedure.query(async () => {
      const [mysqlDb, pgSql] = await Promise.all([getDb(), getPgSql()]);
      return {
        databaseBackend: mysqlDb ? "mysql" : pgSql ? "postgres" : "json-fallback",
        realtime: getRealtimeStats(),
        scheduler: getSchedulerStatus(),
        integrations: {
          llmConfigured: hasConfiguredLLM(),
          geminiConfigured: Boolean(ENV.geminiApiKey),
          openaiConfigured: Boolean(ENV.openaiApiKey),
          cedaMarketConfigured: Boolean(ENV.cedaApiUrl && ENV.cedaApiKey),
          dataGovMarketConfigured: Boolean(ENV.dataGovInApiKey),
          weatherApi: "open-meteo (public)",
          twilioSmsConfigured: Boolean(ENV.twilioAccountSid && ENV.twilioAuthToken),
          sentinelConfigured: Boolean(ENV.sentinelClientId && ENV.sentinelClientSecret),
        },
        checkedAt: new Date().toISOString(),
      };
    }),
  }),

  weather: router({
    current: protectedProcedure
      .input(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }))
      .query(async ({ ctx, input }) => {
        const summary = await fetchOpenMeteoForecast(input.lat, input.lng);
        await saveWeatherSnapshot({
          userId: ctx.user.id,
          locationKey: `${input.lat.toFixed(2)},${input.lng.toFixed(2)}`,
          latitude: input.lat,
          longitude: input.lng,
          temperature: summary.temperature,
          humidity: summary.humidity,
          rainProbability: summary.rainProbability,
          windSpeed: summary.windSpeed,
          et0DailyMm: summary.et0DailyMm,
          weatherCode: summary.weatherCode,
          alertLevel: summary.alertLevel,
          summary: summary.extremeWarnings[0] ?? summary.farmingRecommendations[0] ?? "Normal conditions",
          source: summary.source === "live" ? "open-meteo" : "fallback",
        });
        return summary;
      }),
  }),

  market: router({
    current: protectedProcedure
      .input(
        z.object({
          commodity: z.string().trim().min(1).max(80).default("Tomato"),
          state: z.string().trim().max(80).optional(),
          district: z.string().trim().max(80).optional(),
        }),
      )
      .query(({ input }) => getMarketPrices(input.commodity, input.state, input.district)),
  }),

  crops: router({
    list: protectedProcedure.query(() => listCropsCatalog()),
    create: adminProcedure
      .input(
        z.object({
          name: z.string().trim().min(2).max(80),
          kannadaName: z.string().trim().max(120).optional(),
          hindiName: z.string().trim().max(120).optional(),
          season: z.string().trim().min(2).max(48).default("Kharif / Rabi"),
          durationDays: z.number().int().min(30).max(400).default(110),
          idealMoistureMin: z.number().int().min(10).max(90).default(38),
          idealMoistureMax: z.number().int().min(20).max(95).default(72),
          idealPhMin: z.number().min(4).max(9).default(6.0),
          idealPhMax: z.number().min(4.5).max(9.5).default(7.2),
          idealTempMin: z.number().int().min(5).max(35).default(18),
          idealTempMax: z.number().int().min(15).max(48).default(32),
          waterNeedMm: z.number().int().min(100).max(2000).default(450),
          baseYieldQPerAcre: z.number().min(1).max(500).default(25),
          benchmarkPricePerQ: z.number().int().min(200).max(100000).default(2500),
        }),
      )
      .mutation(({ input }) => createCropCatalogItem(input)),
    recommendations: protectedProcedure.query(({ ctx }) => listCropRecommendations(ctx.user.id)),
    saveRecommendation: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive().nullable().optional(),
          category: z.enum(["crop_selection", "fertilizer", "irrigation", "pest", "rotation"]),
          crop: z.string().trim().min(1).max(80),
          title: z.string().trim().min(2).max(180),
          summary: z.string().trim().min(4).max(2000),
          confidence: z.number().int().min(1).max(100).default(80),
        }),
      )
      .mutation(({ ctx, input }) => saveCropRecommendation(ctx.user.id, input)),
  }),

  soil: router({
    readings: protectedProcedure
      .input(z.object({ plotId: z.number().int().positive().optional() }).optional())
      .query(({ ctx, input }) => listUserSoilReadings(ctx.user.id, input?.plotId)),
    record: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive(),
          nitrogenKgHa: z.number().int().min(0).max(800),
          phosphorusKgHa: z.number().int().min(0).max(400),
          potassiumKgHa: z.number().int().min(0).max(1000),
          ph: z.number().min(3.5).max(10),
          ec: z.number().min(0).max(10).optional(),
          organicCarbonPct: z.number().min(0).max(5).optional(),
          moisturePct: z.number().int().min(0).max(100).optional(),
          labName: z.string().trim().max(140).optional(),
          source: z.enum(["lab", "sensor", "estimate"]).default("lab"),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const record = await createSoilReading(ctx.user.id, input);
        if (!record) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found." });
        if (record.healthScore < 60) {
          await saveCropRecommendation(ctx.user.id, {
            plotId: input.plotId,
            category: "fertilizer",
            crop: "Plot Soil",
            title: `Soil health score ${record.healthScore}/100 requires amendment`,
            summary: `N:${input.nitrogenKgHa} P:${input.phosphorusKgHa} K:${input.potassiumKgHa} kg/ha, pH ${input.ph}. Add compost/FYM and adjust fertilizer split.`,
            confidence: 85,
            source: "soil-lab-analyzer",
          });
        }
        return record;
      }),
  }),

  iot: router({
    devices: protectedProcedure.query(({ ctx }) => listUserIotDevices(ctx.user.id)),
    registerDevice: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive(),
          deviceName: z.string().trim().min(2).max(120),
          deviceType: z.enum(["esp32", "soil_moisture", "temp_humidity", "water_level", "pump_relay"]).default("esp32"),
          firmwareVersion: z.string().trim().max(32).optional(),
          isSimulated: z.boolean().default(false),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const dev = await createIotDevice(ctx.user.id, input);
        if (!dev) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or not owned by your account." });
        await recordAuditLog({
          userId: ctx.user.id,
          actorRole: ctx.user.role,
          action: "iot.device.register",
          resourceType: "iot_device",
          resourceId: String(dev.id),
        });
        return dev;
      }),
    rotateToken: protectedProcedure
      .input(z.object({ deviceId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const dev = await rotateIotDeviceToken(ctx.user.id, input.deviceId);
        if (!dev) throw new TRPCError({ code: "NOT_FOUND", message: "Device not found." });
        return dev;
      }),
    history: protectedProcedure
      .input(z.object({ plotId: z.number().int().positive().optional(), timeframe: z.enum(["24h", "7d", "30d"]).default("7d") }).optional())
      .query(({ ctx, input }) => {
        const hours = input?.timeframe === "24h" ? 24 : input?.timeframe === "30d" ? 720 : 168;
        return getPlotSensorHistory(ctx.user.id, input?.plotId, hours);
      }),
    simulate: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive(),
          deviceId: z.number().int().positive().optional(),
          moisture: z.number().int().min(0).max(100),
          temperature: z.number().int().min(-20).max(65),
          humidity: z.number().int().min(0).max(100),
          waterLevel: z.number().int().min(0).max(100).optional(),
          battery: z.number().int().min(0).max(100).default(90),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const reading = await addSensorReading(ctx.user.id, {
          plotId: input.plotId,
          deviceId: input.deviceId ?? null,
          moisture: input.moisture,
          temperature: input.temperature,
          humidity: input.humidity,
          waterLevel: input.waterLevel ?? null,
          battery: input.battery,
          source: "simulated",
        });
        if (!reading) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found." });
        if (input.deviceId) {
          await markIotDeviceSeen(input.deviceId, input.battery, true);
          emitRealtimeEvent(ctx.user.id, "device:status", {
            deviceId: input.deviceId,
            plotId: input.plotId,
            status: "online",
            batteryLevel: input.battery,
            isSimulated: true,
          });
        }
        emitRealtimeEvent(ctx.user.id, "sensor:reading", {
          plotId: input.plotId,
          deviceId: input.deviceId ?? null,
          moisture: input.moisture,
          temperature: input.temperature,
          humidity: input.humidity,
          waterLevel: input.waterLevel ?? null,
          battery: input.battery,
          source: "simulated",
          recordedAt: reading.recordedAt,
        });
        if (input.moisture < 35) {
          const note = await createNotification({
            userId: ctx.user.id,
            category: "low_moisture",
            severity: input.moisture < 25 ? "critical" : "warning",
            title: `Simulated low moisture (${input.moisture}%)`,
            message: `Plot #${input.plotId} moisture fell below 35%. Review irrigation schedule.`,
            actionView: "Water & irrigation",
          });
          emitRealtimeEvent(ctx.user.id, "notification:new", { notification: note });
        }
        return reading;
      }),
  }),

  sensors: router({
    moistureHistory: protectedProcedure.input(z.object({ lat: z.number(), lng: z.number() })).query(async ({ ctx }) => {
      const [userPlots, readings] = await Promise.all([
        getUserPlots(ctx.user.id),
        getLatestSensorReadings(ctx.user.id),
      ]);
      const plotsMap: Record<string, { values: number[]; moisture: number; source: string }> = {};
      for (const plot of userPlots) {
        const plotReadings = readings
          .filter((r) => r.plotId === plot.id)
          .slice(0, 7)
          .reverse();
        const values = plotReadings.map((r) => r.moisture);
        plotsMap[plot.name] = {
          values,
          moisture: values[values.length - 1] ?? 0,
          source: plotReadings[0]?.source ?? "none",
        };
      }
      const hasHardware = readings.some((r) => r.source === "sensor");
      return {
        plots: plotsMap,
        source: hasHardware ? ("live IoT sensors" as const) : ("saved sensor cache" as const),
        fetchedAt: new Date().toISOString(),
      };
    }),
    readings: protectedProcedure.query(({ ctx }) => getLatestSensorReadings(ctx.user.id)),
    ingest: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive(),
          deviceId: z.number().int().positive().optional(),
          moisture: z.number().int().min(0).max(100),
          temperature: z.number().int().min(-30).max(70),
          humidity: z.number().int().min(0).max(100),
          waterLevel: z.number().int().min(0).max(100).optional(),
          battery: z.number().int().min(0).max(100).default(100),
          source: z.enum(["sensor", "simulated"]).default("simulated"),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const reading = await addSensorReading(ctx.user.id, {
          ...input,
          deviceId: input.deviceId ?? null,
          waterLevel: input.waterLevel ?? null,
        });
        if (!reading) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or sensor reading could not be saved." });
        emitRealtimeEvent(ctx.user.id, "sensor:reading", { ...input, recordedAt: reading.recordedAt });
        return reading;
      }),
  }),

  farm: router({
    farms: router({
      list: protectedProcedure.query(({ ctx }) => listUserFarms(ctx.user.id)),
      create: protectedProcedure
        .input(
          z.object({
            name: z.string().trim().min(2).max(140),
            location: z.string().trim().min(2).max(180),
            district: z.string().trim().max(80).optional(),
            state: z.string().trim().max(80).optional(),
            latitude: z.string().max(32).optional(),
            longitude: z.string().max(32).optional(),
            totalAcres: z.number().min(0.25).max(5000).default(1),
            soilType: z.string().trim().max(80).default("Red loam"),
            waterSource: z.string().trim().max(80).default("Drip / Borewell"),
          }),
        )
        .mutation(({ ctx, input }) => createUserFarm(ctx.user.id, input)),
      delete: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const ok = await deleteUserFarm(ctx.user.id, input.id);
          if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Farm not found." });
          return { success: true as const };
        }),
    }),
    plots: router({
      list: protectedProcedure.query(({ ctx }) => getUserPlots(ctx.user.id)),
      create: protectedProcedure
        .input(
          z.object({
            farmId: z.number().int().positive().optional(),
            name: z.string().trim().min(1).max(120),
            crop: z.string().trim().min(1).max(80),
            areaAcres: z.number().min(0.25).max(1000).default(1),
            soilType: z.string().trim().min(1).max(80).default("Loamy"),
            growthStage: z.string().trim().min(1).max(80).default("Seedling"),
            irrigationMethod: z.string().trim().max(48).default("drip"),
            latitude: z.string().max(32).optional(),
            longitude: z.string().max(32).optional(),
            boundaryGeoJson: z.string().max(15000).optional(),
          }),
        )
        .mutation(async ({ ctx, input }) => {
          const plot = await createUserPlot(ctx.user.id, {
            ...input,
            areaAcres: Math.round(input.areaAcres),
          });
          if (!plot) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Plot could not be created." });
          return plot;
        }),
      update: protectedProcedure
        .input(
          z.object({
            id: z.number().int().positive(),
            farmId: z.number().int().positive().nullable().optional(),
            name: z.string().trim().min(1).max(120).optional(),
            crop: z.string().trim().min(1).max(80).optional(),
            areaAcres: z.number().min(0.25).max(1000).optional(),
            soilType: z.string().trim().min(1).max(80).optional(),
            growthStage: z.string().trim().min(1).max(80).optional(),
            irrigationMethod: z.string().trim().max(48).optional(),
            latitude: z.string().max(32).nullable().optional(),
            longitude: z.string().max(32).nullable().optional(),
            boundaryGeoJson: z.string().max(15000).nullable().optional(),
          }),
        )
        .mutation(async ({ ctx, input }) => {
          const { id, ...rest } = input;
          const updated = await updateUserPlot(ctx.user.id, id, {
            ...rest,
            ...(rest.areaAcres !== undefined ? { areaAcres: Math.round(rest.areaAcres) } : {}),
          });
          if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found." });
          return updated;
        }),
      delete: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const ok = await deleteUserPlot(ctx.user.id, input.id);
          if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found." });
          return { success: true as const };
        }),
    }),
    irrigation: router({
      recommendation: protectedProcedure
        .input(
          z.object({
            soilMoisture: z.number().min(0).max(100),
            threshold: z.number().min(0).max(100),
            rainProbability: z.number().min(0).max(100),
          }),
        )
        .query(({ input }) => {
          if (input.soilMoisture < input.threshold && input.rainProbability < 50) {
            return {
              tone: "amber" as const,
              status: "IRRIGATE SOON",
              title: "Irrigate within 4 hours",
              detail: `Moisture is ${input.soilMoisture}%, below the ${input.threshold}% threshold. Run a short cycle and recheck tomorrow.`,
            };
          }
          if (input.soilMoisture < input.threshold) {
            return {
              tone: "blue" as const,
              status: "WAIT FOR RAIN",
              title: "Hold irrigation for now",
              detail: `${input.rainProbability}% rain is expected. Reassess after the forecast window.`,
            };
          }
          return {
            tone: "green" as const,
            status: "MOISTURE OK",
            title: "No irrigation needed yet",
            detail: "The plot is within its target range. Keep monitoring before the next watering decision.",
          };
        }),
    }),
    cycles: router({
      list: protectedProcedure.query(({ ctx }) => getUserCropCycles(ctx.user.id)),
      create: protectedProcedure
        .input(
          z.object({
            plotId: z.number().int().positive(),
            crop: z.string().trim().min(1).max(80),
            sowingDate: z.coerce.date(),
            expectedHarvestDate: z.coerce.date(),
          }),
        )
        .mutation(async ({ ctx, input }) => {
          if (input.expectedHarvestDate <= input.sowingDate) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Expected harvest must be after sowing date." });
          }
          const id = await createCropCycle(ctx.user.id, input);
          if (!id) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or crop cycle could not be created." });
          return { id };
        }),
      updateStatus: protectedProcedure
        .input(z.object({ id: z.number().int().positive(), status: z.enum(["planned", "active", "harvested"]), actualYieldQ: z.number().min(0).max(10000).optional() }))
        .mutation(async ({ ctx, input }) => {
          const ok = await updateCropCycleStatus(ctx.user.id, input.id, input.status, input.actualYieldQ);
          if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Crop cycle not found." });
          return { success: true as const };
        }),
      scheduleIrrigation: protectedProcedure
        .input(z.object({ id: z.number().int().positive(), cron: z.string().regex(/^\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+\S+$/, "Use a six-field UTC cron expression.") }))
        .mutation(async ({ ctx, input }) => {
          const sessionToken = parseCookieHeader(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
          if (!sessionToken) throw new TRPCError({ code: "UNAUTHORIZED", message: "A browser session is required to create a schedule." });
          const job = await createHeartbeatJob({ name: `irrigation-${ctx.user.id}-${input.id}`, cron: input.cron, path: "/api/scheduled/irrigation-alert", description: "Namma Rytha irrigation alert" }, sessionToken);
          const saved = await setCropCycleSchedule(ctx.user.id, input.id, job.taskUid);
          if (!saved) throw new TRPCError({ code: "NOT_FOUND", message: "Crop cycle not found." });
          return job;
        }),
    }),
    notifications: router({
      preferences: protectedProcedure
        .input(z.object({ phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/).nullable(), notificationChannel: z.enum(["in_app", "sms", "whatsapp"]) }))
        .mutation(async ({ ctx, input }) => {
          const updated = await updateUserNotificationPreferences(ctx.user.id, input.phoneNumber, input.notificationChannel);
          if (!updated) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Notification preferences could not be saved." });
          return { success: true as const };
        }),
      test: protectedProcedure
        .input(z.object({ channel: z.enum(["sms", "whatsapp"]), phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/) }))
        .mutation(async ({ ctx, input }) => {
          try {
            const result = await sendFarmerAlert(input.channel, input.phoneNumber, "Namma Rytha test alert: your notification channel is connected.");
            await createNotificationDeliveryLog({ userId: ctx.user.id, channel: input.channel, status: result.delivered ? "delivered" : "failed", recipient: input.phoneNumber, message: result.message });
            return result;
          } catch (error) {
            await createNotificationDeliveryLog({ userId: ctx.user.id, channel: input.channel, status: "failed", recipient: input.phoneNumber, message: "Delivery request failed." });
            throw error;
          }
        }),
    }),
    planning: router({
      tasks: protectedProcedure.query(({ ctx }) => getUserTasks(ctx.user.id)),
      createTask: protectedProcedure
        .input(z.object({ plotId: z.number().int().positive().optional(), title: z.string().trim().min(1).max(160), detail: z.string().max(1000).optional(), dueDate: z.coerce.date() }))
        .mutation(async ({ ctx, input }) => {
          const task = await createUserTask(ctx.user.id, input);
          if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or task could not be created." });
          return task;
        }),
      completeTask: protectedProcedure
        .input(z.object({ id: z.number().int().positive(), completed: z.boolean() }))
        .mutation(async ({ ctx, input }) => {
          const updated = await setTaskStatus(ctx.user.id, input.id, input.completed);
          if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found." });
          return { success: true as const };
        }),
    }),
    finance: router({
      expenses: protectedProcedure.query(({ ctx }) => getUserExpenses(ctx.user.id)),
      sales: protectedProcedure.query(({ ctx }) => getUserSales(ctx.user.id)),
      summary: protectedProcedure.query(async ({ ctx }) => {
        const [summary, expenses] = await Promise.all([getFinanceSummary(ctx.user.id), getUserExpenses(ctx.user.id)]);
        const byCategory: Record<string, number> = {};
        for (const e of expenses) {
          byCategory[e.category] = (byCategory[e.category] ?? 0) + Number(e.amount || 0);
        }
        return { ...summary, byCategory };
      }),
      addExpense: protectedProcedure
        .input(z.object({ plotId: z.number().int().positive().optional(), category: z.string().trim().min(1).max(80), label: z.string().trim().min(1).max(160), amount: z.number().int().positive().max(100000000) }))
        .mutation(async ({ ctx, input }) => {
          const expense = await createUserExpense(ctx.user.id, input);
          if (!expense) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or expense could not be saved." });
          return expense;
        }),
      deleteExpense: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const ok = await deleteUserExpense(ctx.user.id, input.id);
          if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Expense not found." });
          return { success: true as const };
        }),
      addSale: protectedProcedure
        .input(z.object({ plotId: z.number().int().positive().optional(), crop: z.string().trim().min(1).max(80), quantityKg: z.number().int().positive().max(1000000), pricePerQuintal: z.number().int().positive().max(1000000), totalAmount: z.number().int().positive().max(100000000) }))
        .mutation(async ({ ctx, input }) => {
          const sale = await createUserSale(ctx.user.id, input);
          if (!sale) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found or sale could not be saved." });
          return sale;
        }),
      deleteSale: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const ok = await deleteUserSale(ctx.user.id, input.id);
          if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Sale record not found." });
          return { success: true as const };
        }),
    }),
  }),

  notifications: router({
    list: protectedProcedure
      .input(z.object({ category: z.string().optional() }).optional())
      .query(({ ctx, input }) => listUserNotifications(ctx.user.id, input?.category)),
    unreadCount: protectedProcedure.query(async ({ ctx }) => {
      const items = await listUserNotifications(ctx.user.id);
      return { unread: items.filter((n) => !n.isRead).length };
    }),
    markRead: protectedProcedure
      .input(z.object({ id: z.number().int().positive().optional() }).optional())
      .mutation(async ({ ctx, input }) => {
        await markNotificationRead(ctx.user.id, input?.id);
        return { success: true as const };
      }),
  }),

  announcements: router({
    feed: protectedProcedure.query(({ ctx }) => getPublishedAnnouncements(ctx.user.id)),
    adminList: adminProcedure.query(() => getAllAnnouncements()),
    analytics: adminProcedure
      .input(
        z.object({ startDate: z.coerce.date().optional(), endDate: z.coerce.date().optional(), crop: z.string().trim().max(80).optional(), location: z.string().trim().max(160).optional() }).superRefine((input, ctx) => {
          if (input.startDate && input.endDate && input.endDate <= input.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after start date." });
        }),
      )
      .query(({ input }) => getAnnouncementAnalytics(input)),
    create: adminProcedure
      .input(
        z
          .object({
            title: z.string().trim().min(3).max(120),
            message: z.string().trim().min(3).max(1000),
            ctaLabel: z.string().trim().min(1).max(40).default("Learn more"),
            targetView: z.string().trim().min(1).max(80).default("Community"),
            tone: z.enum(["green", "amber", "blue"]).default("green"),
            status: z.enum(["draft", "published"]).default("draft"),
            targetCrop: z.string().trim().max(80).nullable().optional(),
            targetLocation: z.string().trim().max(160).nullable().optional(),
            publishAt: z.coerce.date(),
            expireAt: z.coerce.date().nullable().optional(),
            translations: z.array(z.object({ language: z.enum(["Kannada", "Hindi"]), title: z.string().trim().min(3).max(120), message: z.string().trim().min(3).max(1000), ctaLabel: z.string().trim().min(1).max(40) })).max(2).default([]),
          })
          .superRefine((input, ctx) => {
            if (input.expireAt && input.expireAt <= input.publishAt) ctx.addIssue({ code: "custom", path: ["expireAt"], message: "Expiry must be after publish date." });
          }),
      )
      .mutation(async ({ ctx, input }) => {
        const { translations, ...announcementInput } = input;
        const announcement = await createAnnouncement({ ...announcementInput, createdBy: ctx.user.id, targetCrop: input.targetCrop || null, targetLocation: input.targetLocation || null, expireAt: input.expireAt || null }, translations);
        if (!announcement) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Announcement could not be saved." });
        if (input.status === "published") {
          emitRealtimeEvent("all", "announcement:published", { announcement });
        }
        return announcement;
      }),
    update: adminProcedure
      .input(
        z
          .object({
            id: z.number().int().positive(),
            title: z.string().trim().min(3).max(120),
            message: z.string().trim().min(3).max(1000),
            ctaLabel: z.string().trim().min(1).max(40),
            targetView: z.string().trim().min(1).max(80),
            tone: z.enum(["green", "amber", "blue"]),
            status: z.enum(["draft", "published", "archived"]),
            targetCrop: z.string().trim().max(80).nullable().optional(),
            targetLocation: z.string().trim().max(160).nullable().optional(),
            publishAt: z.coerce.date(),
            expireAt: z.coerce.date().nullable().optional(),
            translations: z.array(z.object({ language: z.enum(["Kannada", "Hindi"]), title: z.string().trim().min(3).max(120), message: z.string().trim().min(3).max(1000), ctaLabel: z.string().trim().min(1).max(40) })).max(2).default([]),
          })
          .superRefine((input, ctx) => {
            if (input.expireAt && input.expireAt <= input.publishAt) ctx.addIssue({ code: "custom", path: ["expireAt"], message: "Expiry must be after publish date." });
          }),
      )
      .mutation(async ({ input }) => {
        const { id, translations, ...announcementInput } = input;
        const announcement = await updateAnnouncement(id, { ...announcementInput, targetCrop: input.targetCrop || null, targetLocation: input.targetLocation || null, expireAt: input.expireAt || null }, translations);
        if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Announcement not found." });
        return announcement;
      }),
    event: protectedProcedure.input(z.object({ id: z.number().int().positive(), eventType: z.enum(["view", "cta_click"]) })).mutation(async ({ ctx, input }) => {
      if (!(await recordAnnouncementEvent(ctx.user.id, input.id, input.eventType))) throw new TRPCError({ code: "NOT_FOUND", message: "Announcement not found." });
      return { success: true as const };
    }),
    setStatus: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["draft", "published", "archived"]) })).mutation(async ({ input }) => {
      const announcement = await updateAnnouncementStatus(input.id, input.status);
      if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Announcement not found." });
      if (input.status === "published") emitRealtimeEvent("all", "announcement:published", { announcement });
      return announcement;
    }),
    remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      if (!(await deleteAnnouncement(input.id))) throw new TRPCError({ code: "NOT_FOUND", message: "Announcement not found." });
      return { success: true as const };
    }),
  }),

  community: router({
    feed: protectedProcedure
      .input(z.object({ kind: z.enum(["post", "reel"]).optional(), postType: z.enum(["all", "photo", "reel", "question", "knowledge", "success_story"]).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const rows = await getCommunityFeed(ctx.user.id, input?.kind);
        if (input?.postType && input.postType !== "all") {
          return rows.filter((r) => (r as Record<string, unknown>).postType === input.postType);
        }
        return rows;
      }),
    create: protectedProcedure
      .input(
        z.object({
          kind: z.enum(["post", "reel"]).default("post"),
          postType: z.enum(["photo", "reel", "question", "knowledge", "success_story"]).default("photo"),
          cropTag: z.string().trim().max(80).optional(),
          mediaType: z.enum(["image", "video", "none"]).default("none"),
          mediaDataUrl: z.string().max(18_000_000).optional(),
          caption: z.string().trim().min(1).max(1200),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (input.kind === "reel" && input.mediaType !== "video") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Reels must use a video." });
        }
        let mediaUrl = "";
        let mediaKey = "";
        if (input.mediaType !== "none") {
          if (!input.mediaDataUrl || input.mediaDataUrl.length < 32) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Please select a media file or choose text post." });
          }
          const match = input.mediaDataUrl.match(/^data:(image\/(?:png|jpeg|webp)|video\/(?:mp4|webm|quicktime));base64,(.+)$/);
          if (!match?.[1] || !match[2]) throw new TRPCError({ code: "BAD_REQUEST", message: "Upload a supported image or video file." });
          if ((input.mediaType === "image" && !match[1].startsWith("image/")) || (input.mediaType === "video" && !match[1].startsWith("video/"))) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The selected media type does not match the uploaded file." });
          }
          const extension = match[1].split("/")[1].replace("quicktime", "mov");
          const stored = await storagePut(`community/${ctx.user.id}/${Date.now()}.${extension}`, Buffer.from(match[2], "base64"), match[1]);
          mediaUrl = stored.url;
          mediaKey = stored.key;
        }
        const post = await createCommunityPost({
          userId: ctx.user.id,
          kind: input.kind,
          postType: input.postType,
          cropTag: input.cropTag || null,
          mediaType: input.mediaType,
          mediaUrl,
          mediaKey,
          caption: input.caption.trim(),
        });
        if (!post) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "The community post could not be saved." });
        emitRealtimeEvent("all", "community:post", { post });
        return post;
      }),
    like: protectedProcedure.input(z.object({ postId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (!(await getCommunityPost(input.postId))) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found." });
      return toggleCommunityLike(ctx.user.id, input.postId);
    }),
    comments: protectedProcedure.input(z.object({ postId: z.number().int().positive() })).query(async ({ input }) => getCommunityComments(input.postId)),
    comment: protectedProcedure.input(z.object({ postId: z.number().int().positive(), body: z.string().trim().min(1).max(500) })).mutation(async ({ ctx, input }) => {
      if (!(await getCommunityPost(input.postId))) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found." });
      const comment = await addCommunityComment(ctx.user.id, input.postId, input.body);
      if (!comment) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "The comment could not be saved." });
      return comment;
    }),
    follow: protectedProcedure.input(z.object({ targetUserId: z.number().int().positive() })).mutation(({ ctx, input }) => toggleFarmerFollow(ctx.user.id, input.targetUserId)),
    report: protectedProcedure
      .input(z.object({ postId: z.number().int().positive(), reason: z.string().trim().min(4).max(255) }))
      .mutation(async ({ ctx, input }) => {
        if (!(await getCommunityPost(input.postId))) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found." });
        return reportCommunityPost(ctx.user.id, input.postId, input.reason);
      }),
  }),

  assistant: router({
    conversations: protectedProcedure.query(({ ctx }) => listAiConversations(ctx.user.id)),
    createConversation: protectedProcedure
      .input(z.object({ title: z.string().trim().min(1).max(160), language: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]).default("English"), cropContext: z.string().max(80).optional(), plotId: z.number().int().positive().optional() }))
      .mutation(({ ctx, input }) => createAiConversation(ctx.user.id, input)),
    messages: protectedProcedure
      .input(z.object({ conversationId: z.number().int().positive() }))
      .query(({ ctx, input }) => getAiConversationMessages(ctx.user.id, input.conversationId)),
    ask: protectedProcedure
      .input(
        z.object({
          conversationId: z.number().int().positive().optional(),
          question: z.string().min(1).max(1200),
          language: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]).default("English"),
          crop: z.string().max(80),
          stage: z.string().max(80),
          soilMoisture: z.number().min(0).max(100),
          threshold: z.number().min(0).max(100),
          recommendation: z.string().max(240),
          temperature: z.number(),
          rainProbability: z.number().min(0).max(100),
          imageDataUrl: z.string().regex(/^data:image\/(jpeg|jpg|png|webp);base64,/).max(10_000_000).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        let convId = input.conversationId;
        if (!convId) {
          const conv = await createAiConversation(ctx.user.id, {
            title: input.question.slice(0, 72),
            language: input.language,
            cropContext: input.crop,
          });
          convId = Number((conv as Record<string, unknown>)?.id) || undefined;
        }
        const priorRows = convId ? await getAiConversationMessages(ctx.user.id, convId) : [];
        const history = (priorRows as Array<{ role: "user" | "assistant"; content: string }>).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        let storedImageUrl: string | null = null;
        if (input.imageDataUrl) {
          const [, encodedImage] = input.imageDataUrl.split(",", 2);
          if (encodedImage && encodedImage.length <= 10_000_000) {
            const mime = input.imageDataUrl.slice(5, input.imageDataUrl.indexOf(";"));
            const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
            const stored = await storagePut(`assistant-chat/${ctx.user.id}/${Date.now()}.${extension}`, Buffer.from(encodedImage, "base64"), mime);
            storedImageUrl = stored.url;
          }
        }

        const result = await generateAssistantReply({
          ...input,
          farmLocation: ctx.user.farmLocation ?? "Karnataka, India",
          history,
        });

        if (convId) {
          await appendAiMessage({
            conversationId: convId,
            userId: ctx.user.id,
            role: "user",
            content: input.question,
            imageUrl: storedImageUrl,
            providerMode: result.providerMode,
          });
          await appendAiMessage({
            conversationId: convId,
            userId: ctx.user.id,
            role: "assistant",
            content: result.answer,
            providerMode: result.providerMode,
          });
        }

        return { ...result, conversationId: convId ?? null, storedImageUrl };
      }),
    escalate: protectedProcedure
      .input(z.object({ question: z.string().min(1).max(800), crop: z.string().max(80), language: z.string().max(30), imageDataUrl: z.string().regex(/^data:image\/(jpeg|jpg|png|webp);base64,/, "Only JPEG, PNG, or WebP images are supported").optional() }))
      .mutation(async ({ ctx, input }) => {
        let imageKey = `assistant-query/${ctx.user.id}/${Date.now()}`;
        if (input.imageDataUrl) {
          const [, encodedImage] = input.imageDataUrl.split(",", 2);
          if (!encodedImage || encodedImage.length > 11_000_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Please choose an image smaller than 8 MB." });
          const mime = input.imageDataUrl.slice(5, input.imageDataUrl.indexOf(";"));
          const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
          const stored = await storagePut(`agronomist-requests/${ctx.user.id}/${Date.now()}.${extension}`, Buffer.from(encodedImage, "base64"), mime);
          imageKey = stored.key;
        }
        const result = await createAgronomistReviewRequest({ userId: ctx.user.id, imageKey, crop: input.crop, farmerNote: `Chatbot escalation (${input.language}): ${input.question}`, status: "requested" });
        if (!result) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Agronomist requests are temporarily unavailable. Please try again." });
        return { success: true as const, message: "Your question has been sent to an agronomist. The team will follow up soon." };
      }),
    inbox: protectedProcedure.query(({ ctx }) => getAgronomistReviewRequests(ctx.user.id)),
    markRead: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => markAgronomistReviewRead(ctx.user.id, input.id)),
    transcribeAudio: protectedProcedure
      .input(z.object({ audioDataUrl: z.string().regex(/^data:audio\/(webm|ogg|wav|mpeg|mp4);base64,/, "Unsupported audio format"), language: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]).default("English") }))
      .mutation(async ({ ctx, input }) => {
        const [, encodedAudio] = input.audioDataUrl.split(",", 2);
        if (!encodedAudio || encodedAudio.length > 22_000_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Please keep the voice note under 16 MB." });
        const mime = input.audioDataUrl.slice(5, input.audioDataUrl.indexOf(";"));
        const stored = await storagePut(`voice-notes/${ctx.user.id}/${Date.now()}.webm`, Buffer.from(encodedAudio, "base64"), mime);
        const languageCode: Record<string, string> = { English: "en", Kannada: "kn", Hindi: "hi", Telugu: "te", Tamil: "ta" };
        const result = await transcribeAudio({ audioUrl: stored.url, language: languageCode[input.language], prompt: "Farmer question about crops, irrigation, soil moisture, or weather." });
        return { text: "text" in result ? result.text ?? "" : "" };
      }),
  }),

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    farmerProfile: protectedProcedure.query(({ ctx }) => getFarmerProfile(ctx.user.id)),
    updateFarmerProfile: protectedProcedure
      .input(
        z.object({
          district: z.string().trim().max(80).nullable().optional(),
          state: z.string().trim().max(80).nullable().optional(),
          primarySoilType: z.string().trim().max(80).optional(),
          irrigationSource: z.string().trim().max(80).optional(),
          totalAcres: z.number().min(0).max(10000).optional(),
          farmingExperienceYears: z.number().int().min(0).max(90).optional(),
          preferredCrops: z.string().trim().max(240).nullable().optional(),
        }),
      )
      .mutation(({ ctx, input }) => upsertFarmerProfile(ctx.user.id, input)),
    profile: protectedProcedure
      .input(z.object({ name: z.string().trim().min(2).max(120), farmLocation: z.string().trim().min(2).max(160), preferredLanguage: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]) }))
      .mutation(async ({ ctx, input }) => {
        const user = await updateUserProfile(ctx.user.id, input);
        if (!user) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Your profile could not be saved right now." });
        return user;
      }),
    setLanguage: protectedProcedure
      .input(z.object({ preferredLanguage: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]) }))
      .mutation(async ({ ctx, input }) => {
        return updateUserProfile(ctx.user.id, {
          name: ctx.user.name || "Farmer",
          farmLocation: ctx.user.farmLocation || "Kolar district, Karnataka",
          preferredLanguage: input.preferredLanguage,
        });
      }),
    avatar: protectedProcedure.input(z.object({ imageDataUrl: z.string().max(7_000_000) })).mutation(async ({ ctx, input }) => {
      const match = input.imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
      if (!match) throw new TRPCError({ code: "BAD_REQUEST", message: "Please upload a PNG, JPEG, or WebP image." });
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length > 5_000_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Please keep your profile photo under 5 MB." });
      const extension = match[1] === "image/jpeg" ? "jpg" : match[1].slice("image/".length);
      const stored = await storagePut(`avatars/${ctx.user.id}/${Date.now()}.${extension}`, buffer, match[1]);
      const user = await updateUserAvatar(ctx.user.id, stored.url);
      if (!user) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Your profile photo could not be saved right now." });
      return user;
    }),
    alertHistory: protectedProcedure.query(({ ctx }) => getUserNotificationDeliveryLogs(ctx.user.id)),
    signInHistory: protectedProcedure.query(({ ctx }) => getUserSignInHistory(ctx.user.id)),
    alertRetry: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const log = await getUserNotificationDeliveryLog(ctx.user.id, input.id);
      if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Alert record not found." });
      if (log.status !== "failed") throw new TRPCError({ code: "BAD_REQUEST", message: "Only failed alerts can be retried." });
      try {
        const result = await sendFarmerAlert(log.channel, log.recipient, log.message);
        await createNotificationDeliveryLog({ userId: ctx.user.id, channel: log.channel, status: result.delivered ? "delivered" : "failed", recipient: log.recipient, message: result.message });
        return result;
      } catch (error) {
        await createNotificationDeliveryLog({ userId: ctx.user.id, channel: log.channel, status: "failed", recipient: log.recipient, message: "Retry request failed." });
        throw error;
      }
    }),
    register: publicProcedure
      .input(
        z.object({
          name: z.string().trim().min(2).max(100),
          identifier: z.string().trim().min(3).max(120),
          password: z.string().min(6).max(120),
          farmLocation: z.string().trim().min(2).max(160).optional(),
          district: z.string().trim().max(80).optional(),
          preferredLanguage: z.enum(["English", "Kannada", "Hindi", "Telugu", "Tamil"]).default("English"),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const existing = await getUserByEmailOrIdentifier(input.identifier);
        if (existing) {
          throw new TRPCError({ code: "CONFLICT", message: "An account with this email or mobile identifier already exists. Please sign in instead." });
        }
        const created = await upsertNormalUser(input.identifier, input.name, input.password, "user");
        const signedInUser = await getUserByOpenId(created.openId);
        if (!signedInUser) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Account creation failed." });
        }
        await updateUserProfile(signedInUser.id, {
          name: input.name,
          farmLocation: input.farmLocation ?? (input.district ? `${input.district}, Karnataka` : "Kolar district, Karnataka"),
          preferredLanguage: input.preferredLanguage,
        });
        await upsertFarmerProfile(signedInUser.id, {
          district: input.district ?? "Kolar",
          state: "Karnataka",
        });
        await createUserFarm(signedInUser.id, {
          name: `${input.name}'s Farm`,
          location: input.farmLocation ?? "Kolar district, Karnataka",
          district: input.district ?? "Kolar",
          state: "Karnataka",
          totalAcres: 2,
        });
        const sessionToken = await sdk.createSessionToken(created.openId, { name: created.name, expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        await createSignInHistory(signedInUser.id, "Registration");
        await recordAuditLog({ userId: signedInUser.id, actorRole: "user", action: "auth.register", resourceType: "user", resourceId: String(signedInUser.id) });
        return { success: true as const, name: created.name, role: signedInUser.role };
      }),
    login: publicProcedure
      .input(
        z.object({
          identifier: z.string().trim().min(2).max(120),
          password: z.string().min(4).max(120),
          name: z.string().trim().max(100).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const existing = await getUserByEmailOrIdentifier(input.identifier);
        if (!existing) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email/phone or password. Please check your credentials or register a new farmer account." });
        }
        if (existing.isActive === false) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Your account has been suspended. Please contact support." });
        }
        if (existing.passwordHash) {
          if (!verifyUserPassword(input.password, existing.passwordHash)) {
            await recordAuditLog({ userId: existing.id, actorRole: existing.role, action: "auth.login", resourceType: "user", resourceId: String(existing.id), status: "failure" });
            throw new TRPCError({ code: "UNAUTHORIZED", message: "Incorrect password. Please try again or reset your password." });
          }
        } else {
          // One-time password backfill for legacy passwordless accounts
          await updateUserPasswordHash(existing.id, input.password);
        }

        const displayName = existing.name || input.name?.trim() || input.identifier.split("@")[0] || "Farmer";
        const sessionToken = await sdk.createSessionToken(existing.openId, { name: displayName, expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        await createSignInHistory(existing.id, "Password Login");
        await recordAuditLog({ userId: existing.id, actorRole: existing.role, action: "auth.login", resourceType: "user", resourceId: String(existing.id) });
        return { success: true as const, name: displayName, role: existing.role };
      }),
    requestPasswordReset: publicProcedure
      .input(z.object({ identifier: z.string().trim().min(3).max(120) }))
      .mutation(async ({ input }) => {
        const user = await getUserByEmailOrIdentifier(input.identifier);
        if (!user) {
          return { success: true as const, message: "If an account exists for that identifier, reset instructions are ready." };
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        const tokenHash = createHash("sha256").update(code).digest("hex");
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        await setPasswordResetToken(user.id, tokenHash, expiresAt);
        await recordAuditLog({ userId: user.id, actorRole: user.role, action: "auth.password_reset.requested", resourceType: "user", resourceId: String(user.id) });
        return {
          success: true as const,
          message: "Reset verification code generated (valid 15 minutes).",
          ...(!ENV.isProduction ? { devResetCode: code } : {}),
        };
      }),
    resetPassword: publicProcedure
      .input(z.object({ identifier: z.string().trim().min(3).max(120), token: z.string().trim().min(6).max(64), newPassword: z.string().min(6).max(120) }))
      .mutation(async ({ input }) => {
        const user = await getUserByEmailOrIdentifier(input.identifier);
        if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired reset code." });
        }
        const tokenHash = createHash("sha256").update(input.token.trim()).digest("hex");
        if (tokenHash !== user.resetTokenHash || new Date(user.resetTokenExpiresAt).getTime() < Date.now()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired reset code." });
        }
        await updateUserPasswordHash(user.id, input.newPassword);
        await recordAuditLog({ userId: user.id, actorRole: user.role, action: "auth.password_reset.completed", resourceType: "user", resourceId: String(user.id) });
        return { success: true as const };
      }),
    demoLogin: publicProcedure.mutation(async ({ ctx }) => {
      try {
        const demoUser = await upsertNormalUser("demo-farmer", "Demo Farmer", undefined, "user");
        const sessionToken = await sdk.createSessionToken(demoUser.openId, { name: demoUser.name, expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        try {
          const signedInUser = await getUserByOpenId(demoUser.openId);
          if (signedInUser) await createSignInHistory(signedInUser.id, "Demo Access");
        } catch {}
        return { success: true as const, name: demoUser.name };
      } catch (error) {
        console.error("[Auth] Demo login error:", error);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Demo access failed: " + (error instanceof Error ? error.message : String(error)) });
      }
    }),
    phoneOtpSend: publicProcedure.input(z.object({ phone: z.string().min(8).max(20) })).mutation(async ({ input }) => {
      const phone = normalizePhone(input.phone);
      try {
        const limiter = await getOtpLimiter();
        if (!(await limiter.claimSendCooldown(phone))) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Please wait a minute before requesting another code." });
        }
        await sendPhoneOtp(phone);
        return { success: true as const, phoneMasked: `${phone.slice(0, 3)}••••${phone.slice(-2)}` };
      } catch (error) {
        console.error("[PhoneOTP] Send failed", error);
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: error instanceof Error ? error.message : "SMS verification is temporarily unavailable." });
      }
    }),
    phoneOtpVerify: publicProcedure.input(z.object({ phone: z.string().min(8).max(20), code: z.string().regex(/^\d{6}$/) })).mutation(async ({ ctx, input }) => {
      const phone = normalizePhone(input.phone);
      try {
        const limiter = await getOtpLimiter();
        const attempt = await limiter.consumeVerificationAttempt(phone);
        if (!attempt.allowed) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many incorrect attempts or the verification window expired. Request a new code." });
        const result = await checkPhoneOtp(phone, input.code);
        if (result.status !== "approved" || result.valid !== true) throw new TRPCError({ code: "UNAUTHORIZED", message: "That code is not correct. Please try again." });
        await limiter.clear(phone);
        const user = await upsertPhoneUser(phone);
        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name, expiresInMs: ONE_YEAR_MS });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        const signedInUser = await getUserByOpenId(user.openId);
        if (signedInUser) await createSignInHistory(signedInUser.id, "Phone OTP");
        return { success: true as const };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        console.error("[PhoneOTP] Verify failed", error);
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "We could not verify that code right now. Please try again." });
      }
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  crop: router({
    history: protectedProcedure.input(z.object({ plotName: z.string().max(120).optional() }).optional()).query(({ ctx, input }) => getCropDiagnosisHistory(ctx.user.id, input?.plotName)),
    diagnose: protectedProcedure.input(cropDiagnosisInput).mutation(async ({ ctx, input }) => {
      const [, encodedImage] = input.imageDataUrl.split(",", 2);
      if (!encodedImage || encodedImage.length > 11_000_000) {
        throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Please choose an image smaller than 8 MB." });
      }
      const mime = input.imageDataUrl.slice(5, input.imageDataUrl.indexOf(";"));
      const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const stored = await storagePut(`crop-diagnosis/${ctx.user.id}/${Date.now()}.${extension}`, Buffer.from(encodedImage, "base64"), mime);
      const diagnosis = await runCropDiagnosisAI(input);
      await createCropDiagnosisHistory({
        userId: ctx.user.id,
        plotName: input.plotName,
        crop: input.crop,
        imageKey: stored.key,
        likelyCondition: diagnosis.likelyCondition,
        category: diagnosis.category,
        confidence: Math.round(diagnosis.confidence * 100),
        severity: diagnosis.severity,
        symptoms: input.symptoms ?? null,
        explanation: diagnosis.explanation,
        immediateActionsJson: JSON.stringify(diagnosis.immediateActions),
        preventionStepsJson: JSON.stringify(diagnosis.preventionSteps),
        providerMode: diagnosis.providerMode,
        needsAgronomist: diagnosis.needsAgronomist ? 1 : 0,
      });
      if (diagnosis.severity === "high" || diagnosis.needsAgronomist) {
        const note = await createNotification({
          userId: ctx.user.id,
          category: "disease",
          severity: diagnosis.severity === "high" ? "critical" : "warning",
          title: `Crop alert (${input.plotName}): ${diagnosis.likelyCondition}`,
          message: `${diagnosis.safetyNote}`,
          actionView: "Diagnose crop",
        });
        emitRealtimeEvent(ctx.user.id, "notification:new", { notification: note });
      }
      return {
        ...diagnosis,
        imageUrl: stored.url,
        imageKey: stored.key,
        plotName: input.plotName,
        crop: input.crop,
        reviewedBy: diagnosis.needsAgronomist || diagnosis.confidence < 0.7 ? "Agronomist review recommended" : "AI first check",
        disclaimer:
          diagnosis.providerMode === "live-llm"
            ? "AI screening is decision support, not a confirmed lab diagnosis. Confirm severe cases with a qualified agronomist."
            : "Local visual & symptom screening (demo mode — connect GEMINI_API_KEY for cloud vision AI). Not a confirmed diagnosis.",
      };
    }),
    requestReview: protectedProcedure
      .input(z.object({ imageKey: z.string().min(1).max(512), crop: z.string().min(1).max(80), aiCondition: z.string().max(255).optional(), aiConfidence: z.number().min(0).max(1).optional(), farmerNote: z.string().max(800).optional() }))
      .mutation(async ({ ctx, input }) => {
        const ownedImagePrefixes = [`crop-diagnosis/${ctx.user.id}/`, `agronomist-requests/${ctx.user.id}/`];
        if (!ownedImagePrefixes.some((prefix) => input.imageKey.startsWith(prefix))) {
          throw new TRPCError({ code: "FORBIDDEN", message: "You can only submit images from your own crop history." });
        }
        const result = await createAgronomistReviewRequest({
          userId: ctx.user.id,
          imageKey: input.imageKey,
          crop: input.crop,
          aiCondition: input.aiCondition,
          aiConfidence: input.aiConfidence === undefined ? undefined : Math.round(input.aiConfidence * 100),
          farmerNote: input.farmerNote,
          status: "requested",
        });
        if (!result) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Review requests are temporarily unavailable." });
        return { success: true as const, message: "Your crop photo has been sent to an agronomist for manual review." };
      }),
  }),

  digitalTwin: router({
    overview: protectedProcedure.input(z.object({ lat: z.number().default(13.135), lng: z.number().default(78.132) }).optional()).query(async ({ ctx, input }) => {
      const [plots, weather, readings, scenarios] = await Promise.all([
        getUserPlots(ctx.user.id),
        fetchOpenMeteoForecast(input?.lat ?? 13.135, input?.lng ?? 78.132),
        getLatestSensorReadings(ctx.user.id),
        listDigitalTwinScenarios(ctx.user.id),
      ]);
      const enrichedPlots = plots.map((plot, idx) => {
        const profile = resolveCropProfile(plot.crop);
        const reading = readings.find((r) => r.plotId === plot.id);
        const moisture = reading?.moisture ?? (idx === 0 ? 46 : 58);
        const stageKey = (Object.keys(profile.kcByStage).find((k) => k.toLowerCase() === plot.growthStage.toLowerCase()) ?? "Flowering") as keyof typeof profile.kcByStage;
        const kc = profile.kcByStage[stageKey] ?? 0.95;
        const acres = Math.max(0.5, Number(plot.areaAcres || 1));
        const dailyWaterLiters = Math.round((weather.et0DailyMm * kc * 4046.86 * acres) / 0.88);
        const estimatedProductionQ = Number((profile.baseYieldQuintalsPerAcre * acres).toFixed(1));
        const healthScore = Math.min(96, Math.max(52, Math.round(68 + (moisture > 40 && moisture < 75 ? 16 : -8))));
        return {
          ...plot,
          areaAcres: acres,
          moisturePct: moisture,
          temperatureC: reading?.temperature ?? weather.temperature,
          dailyWaterReqLiters: dailyWaterLiters,
          estimatedProductionQ,
          estimatedRevenueInr: Math.round(estimatedProductionQ * profile.benchmarkPricePerQuintal),
          healthScore,
          soilPh: plot.soilType.toLowerCase().includes("clay") ? 6.6 : 6.8,
          npkStatus: plot.crop === "Tomato" ? "N: Moderate · P: Good · K: High" : "N: Adequate · P: Good · K: Good",
          sensorSource: reading ? (reading.source === "sensor" ? "sensor" : "simulated") : "modelled",
        };
      });
      return { plots: enrichedPlots, weather, scenarios };
    }),
    simulate: protectedProcedure
      .input(
        z.object({
          plotName: z.string().min(1).max(120),
          baseCrop: z.string().min(1).max(80),
          areaAcres: z.number().min(0.25).max(500),
          soilType: z.string().default("Loamy"),
          growthStage: z.string().default("Flowering"),
          soilMoisturePct: z.number().min(0).max(100).default(46),
          rainfallDeltaPct: z.number().min(-80).max(80),
          fertilizerCostDeltaPct: z.number().min(-30).max(150),
          switchToCrop: z.string().optional(),
          irrigationReductionPct: z.number().min(0).max(75),
          harvestDelayDays: z.number().int().min(0).max(21),
        }),
      )
      .mutation(({ input }) => runDigitalTwinSimulation(input)),
    saveScenario: protectedProcedure
      .input(z.object({ plotName: z.string().min(1).max(120), baseCrop: z.string().min(1).max(80), scenarioName: z.string().trim().min(2).max(120), params: z.record(z.string(), z.unknown()), results: z.record(z.string(), z.unknown()) }))
      .mutation(({ ctx, input }) => saveDigitalTwinScenario(ctx.user.id, input.plotName, input.baseCrop, input.scenarioName, input.params, input.results)),
  }),

  disease: router({
    forecastRisk: protectedProcedure
      .input(z.object({ crop: z.string().min(1).max(80), plotName: z.string().optional(), lat: z.number().default(13.135), lng: z.number().default(78.132) }))
      .query(async ({ ctx, input }) => {
        const [weather, history] = await Promise.all([fetchOpenMeteoForecast(input.lat, input.lng), getCropDiagnosisHistory(ctx.user.id, input.plotName)]);
        return computeDiseaseRiskForecast(input.crop, weather, history);
      }),
    aiStatus: protectedProcedure.query(() => ({ liveLlmConfigured: hasConfiguredLLM() })),
    treatments: protectedProcedure.query(({ ctx }) => listTreatmentLogs(ctx.user.id)),
    logTreatment: protectedProcedure
      .input(z.object({ plotName: z.string().trim().min(1).max(120), crop: z.string().trim().min(1).max(80), conditionName: z.string().trim().min(1).max(255), treatmentApplied: z.string().trim().min(2).max(500), outcome: z.string().trim().min(1).max(64).default("monitoring") }))
      .mutation(({ ctx, input }) => addTreatmentLog(ctx.user.id, input)),
  }),

  irrigationIntel: router({
    budgetPlan: protectedProcedure
      .input(z.object({ availableDailyLiters: z.number().min(1000).max(5_000_000).default(42000), lat: z.number().default(13.135), lng: z.number().default(78.132) }))
      .query(async ({ ctx, input }) => {
        const [plots, weather, readings, logs] = await Promise.all([
          getUserPlots(ctx.user.id),
          fetchOpenMeteoForecast(input.lat, input.lng),
          getLatestSensorReadings(ctx.user.id),
          listWaterUsageLogs(ctx.user.id),
        ]);
        const budgetPlots = plots.map((p, i) => ({
          plotName: p.name,
          crop: p.crop,
          areaAcres: Math.max(0.5, Number(p.areaAcres || 1)),
          growthStage: p.growthStage || "Flowering",
          soilMoisturePct: readings.find((r) => r.plotId === p.id)?.moisture ?? (i === 0 ? 46 : 58),
        }));
        const weekMs = 7 * 86400_000;
        const weeklyUsed = logs.filter((l) => Date.now() - new Date(l.loggedAt).getTime() <= weekMs).reduce((s, l) => s + l.litersUsed, 0);
        const plan = computeWaterBudgetPlan(input.availableDailyLiters, budgetPlots, weather, weeklyUsed);
        return { plan, weather, logs };
      }),
    logUsage: protectedProcedure
      .input(z.object({ plotName: z.string().min(1).max(120), litersUsed: z.number().int().min(100).max(5_000_000), litersRecommended: z.number().int().min(0).max(5_000_000), method: z.enum(["drip", "sprinkler", "flood"]).default("drip") }))
      .mutation(({ ctx, input }) => logWaterUsage(ctx.user.id, input.plotName, input.litersUsed, input.litersRecommended, input.method)),
    schedules: protectedProcedure.query(({ ctx }) => listIrrigationSchedules(ctx.user.id)),
    saveSchedule: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive().optional(),
          plotId: z.number().int().positive(),
          crop: z.string().trim().min(1).max(80),
          growthStage: z.string().trim().min(1).max(80).default("Flowering"),
          minMoistureThreshold: z.number().int().min(10).max(85).default(38),
          targetMoisture: z.number().int().min(20).max(95).default(55),
          preferredWindow: z.string().trim().max(64).default("06:00 - 07:30"),
          durationMinutes: z.number().int().min(5).max(360).default(35),
          autoHoldOnRain: z.boolean().default(true),
          pumpAuthorized: z.boolean().default(false),
          safetyMaxMoisture: z.number().int().min(40).max(95).default(78),
          isActive: z.boolean().default(true),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const saved = await upsertIrrigationSchedule(ctx.user.id, input);
        if (!saved) throw new TRPCError({ code: "NOT_FOUND", message: "Plot not found." });
        return saved;
      }),
    history: protectedProcedure.query(({ ctx }) => listIrrigationHistory(ctx.user.id)),
    trigger: protectedProcedure
      .input(
        z.object({
          plotId: z.number().int().positive(),
          scheduleId: z.number().int().positive().optional(),
          farmerAuthorizedConfirmed: z.boolean(),
          rainProbability: z.number().min(0).max(100).optional(),
          overrideRainHold: z.boolean().default(false),
          durationMinutes: z.number().int().min(5).max(240).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const result = await triggerAuthorizedIrrigation({ ...input, userId: ctx.user.id });
        const note = await createNotification({
          userId: ctx.user.id,
          category: "irrigation",
          severity: result.status === "blocked_safety" ? "warning" : "info",
          title: result.status === "completed" ? `Irrigation started · ${result.plotName}` : `Irrigation safety hold · ${result.plotName}`,
          message: result.safetyNote,
          actionView: "Water & irrigation",
        });
        emitRealtimeEvent(ctx.user.id, "irrigation:event", result);
        emitRealtimeEvent(ctx.user.id, "notification:new", { notification: note });
        return result;
      }),
  }),

  mandi: router({
    evaluateOffer: protectedProcedure
      .input(z.object({ crop: z.string().min(1).max(80), quantityQuintals: z.number().min(0.5).max(5000), buyerOfferPerQuintal: z.number().min(100).max(100000), productionCostTotal: z.number().min(0).max(100_000_000), transportRatePerKmPerQuintal: z.number().min(0.5).max(50).default(3.5) }))
      .query(({ input }) => evaluateMandiOffer(input)),
    offerHistory: protectedProcedure.query(({ ctx }) => listMandiOffers(ctx.user.id)),
    saveOffer: protectedProcedure
      .input(z.object({ crop: z.string().min(1).max(80), quantityQ: z.number().int().min(1).max(10000), buyerOfferPerQ: z.number().int().min(100).max(200000), verdict: z.string().min(1).max(32), bestMandi: z.string().min(1).max(120), netProfit: z.number().int() }))
      .mutation(({ ctx, input }) => saveMandiOffer(ctx.user.id, input)),
  }),

  profit: router({
    compareCrops: protectedProcedure
      .input(
        z.object({
          crops: z
            .array(
              z.object({
                crop: z.string().min(1).max(80),
                areaAcres: z.number().min(0.25).max(500),
                seedCost: z.number().min(0).optional(),
                fertilizerCost: z.number().min(0).optional(),
                labourCost: z.number().min(0).optional(),
                waterCost: z.number().min(0).optional(),
                machineryCost: z.number().min(0).optional(),
                expectedYieldQ: z.number().min(0.1).optional(),
                expectedPricePerQ: z.number().min(100).optional(),
              }),
            )
            .min(3)
            .max(8),
          constraints: z.object({ currentCrop: z.string().min(1).max(80), availableWaterLevel: z.enum(["Scarce", "Moderate", "Abundant"]), maxBudgetTotal: z.number().min(1000).max(50_000_000), riskAppetite: z.enum(["Conservative", "Balanced", "High-Return"]) }),
        }),
      )
      .mutation(({ input }) => compareCropsAndRecommendSwitch(input.crops, input.constraints)),
    savedPlans: protectedProcedure.query(({ ctx }) => listProfitPlans(ctx.user.id)),
    savePlan: protectedProcedure
      .input(z.object({ crop: z.string().min(1).max(80), scenarioMode: z.string().min(1).max(24).default("Expected"), budgetTotal: z.number().int().min(1000), expectedNetProfit: z.number().int(), roiPct: z.number().int() }))
      .mutation(({ ctx, input }) => saveProfitPlan(ctx.user.id, input)),
  }),

  satellite: router({
    insights: protectedProcedure.input(z.object({ lat: z.number().default(13.135), lng: z.number().default(78.132) }).optional()).query(async ({ ctx, input }) => {
      const [plots, weather] = await Promise.all([getUserPlots(ctx.user.id), fetchOpenMeteoForecast(input?.lat ?? 13.135, input?.lng ?? 78.132)]);
      const result = buildSatellitePlotInsights(plots, weather, input?.lat ?? 13.135, input?.lng ?? 78.132);
      return { ...result, dataMode: result.configuredSentinel ? ("live" as const) : ("modeled-estimate" as const) };
    }),
  }),

  dashboard: router({
    farmToday: protectedProcedure.query(({ ctx }) => getFarmTodayActions(ctx.user.id)),
    markActionDone: protectedProcedure.input(z.object({ actionId: z.string().min(1).max(80), taskId: z.number().int().positive().optional() })).mutation(({ ctx, input }) => markTodayActionDone(ctx.user.id, input.actionId, input.taskId)),
  }),

  wasteExchange: router({
    list: protectedProcedure.input(z.object({ category: z.string().optional(), district: z.string().optional(), search: z.string().optional() }).optional()).query(({ input }) => listWasteExchange(input)),
    create: protectedProcedure
      .input(z.object({ category: z.enum(["organic_waste", "crop_residue", "compost", "manure", "by_product"]), title: z.string().trim().min(4).max(160), description: z.string().trim().min(5).max(1000), quantityKg: z.number().int().min(10).max(500000), pricePerKg: z.number().int().min(0).max(1000), isFree: z.boolean().default(false), location: z.string().trim().min(2).max(160), district: z.string().trim().min(2).max(80), contactPhone: z.string().trim().min(8).max(32) }))
      .mutation(({ ctx, input }) => createWasteListing({ ...input, pricePerKg: input.isFree ? 0 : input.pricePerKg, userId: ctx.user.id, sellerName: ctx.user.name || "Farmer" })),
    inquire: protectedProcedure
      .input(z.object({ listingId: z.number().int().positive(), buyerPhone: z.string().trim().min(8).max(32), message: z.string().trim().min(4).max(500) }))
      .mutation(({ ctx, input }) => createWasteInquiry(input.listingId, ctx.user.id, ctx.user.name || "Buyer Farmer", input.buyerPhone, input.message)),
    setStatus: protectedProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["active", "claimed", "closed"]) })).mutation(async ({ ctx, input }) => {
      const ok = await updateWasteListingStatus(ctx.user.id, input.id, input.status);
      if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Listing not found or not owned by your account." });
      return { success: true as const };
    }),
  }),

  regionalIntel: router({
    list: protectedProcedure.input(z.object({ category: z.string().optional(), verification: z.enum(["all", "verified", "unverified"]).optional() }).optional()).query(({ input }) => listRegionalIntelReports(input)),
    submit: protectedProcedure
      .input(z.object({ category: z.enum(["pest_attack", "crop_disease", "unusual_rainfall", "water_shortage", "crop_damage", "market_change"]), title: z.string().trim().min(4).max(160), crop: z.string().trim().min(2).max(80), severity: z.enum(["low", "moderate", "high"]).default("moderate"), description: z.string().trim().min(6).max(1000), location: z.string().trim().min(2).max(160), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }))
      .mutation(({ ctx, input }) => createRegionalIntelReport({ ...input, userId: ctx.user.id, reporterName: ctx.user.name || "Local Farmer" })),
    corroborate: protectedProcedure.input(z.object({ reportId: z.number().int().positive() })).mutation(({ ctx, input }) => corroborateRegionalIntel(input.reportId, ctx.user.id)),
    verify: adminProcedure.input(z.object({ reportId: z.number().int().positive(), verified: z.boolean() })).mutation(({ ctx, input }) => verifyRegionalIntelByAdmin(input.reportId, input.verified, ctx.user.name || "KVK Admin")),
  }),

  failureAnalysis: router({
    history: protectedProcedure.query(({ ctx }) => listCropFailureAnalyses(ctx.user.id)),
    analyze: protectedProcedure
      .input(z.object({ crop: z.string().trim().min(1).max(80), soilType: z.string().trim().min(2).max(80), soilPh: z.number().min(3.5).max(10), irrigationMethod: z.string().trim().min(2).max(80), irrigationFrequency: z.string().trim().min(2).max(120), fertilizerUsage: z.string().trim().min(2).max(200), weatherConditions: z.string().trim().min(2).max(200), symptoms: z.array(z.string()).min(1).max(12), notes: z.string().max(800).optional(), historicalYieldQ: z.number().min(0.1).max(10000), actualYieldQ: z.number().min(0).max(10000), saveToHistory: z.boolean().default(true) }))
      .mutation(async ({ ctx, input }) => {
        const analysis = analyzeCropFailure(input);
        if (input.saveToHistory) {
          await saveCropFailureAnalysis({ userId: ctx.user.id, crop: input.crop, soilType: input.soilType, soilPh: input.soilPh, historicalYieldQ: input.historicalYieldQ, actualYieldQ: input.actualYieldQ, yieldDropPct: analysis.yieldDropPct, analysis });
        }
        return analysis;
      }),
  }),

  farmMemory: router({
    list: protectedProcedure.query(({ ctx }) => listFarmMemory(ctx.user.id)),
    create: protectedProcedure
      .input(z.object({ recordType: z.string().trim().min(1).max(32).default("harvest"), crop: z.string().trim().min(1).max(80), plotName: z.string().trim().min(1).max(120).default("General"), sowingDate: z.string().nullable().optional(), harvestDate: z.string().nullable().optional(), quantityQ: z.number().min(0).max(100000).nullable().optional(), pricePerQ: z.number().min(0).max(100000).nullable().optional(), notes: z.string().max(2000).nullable().optional() }))
      .mutation(({ ctx, input }) => createFarmMemory(ctx.user.id, { recordType: input.recordType, crop: input.crop, plotName: input.plotName, sowingDate: input.sowingDate ?? null, harvestDate: input.harvestDate ?? null, quantityQ: input.quantityQ ?? null, pricePerQ: input.pricePerQ ?? null, notes: input.notes ?? null })),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), recordType: z.string().trim().min(1).max(32).optional(), crop: z.string().trim().min(1).max(80).optional(), plotName: z.string().trim().min(1).max(120).optional(), sowingDate: z.string().nullable().optional(), harvestDate: z.string().nullable().optional(), quantityQ: z.number().min(0).max(100000).nullable().optional(), pricePerQ: z.number().min(0).max(100000).nullable().optional(), notes: z.string().max(2000).nullable().optional() }))
      .mutation(async ({ ctx, input }) => {
        const { id, ...rest } = input;
        const updated = await updateFarmMemory(ctx.user.id, id, rest);
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Record not found." });
        return updated;
      }),
    delete: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      await deleteFarmMemory(ctx.user.id, input.id);
      return { success: true as const };
    }),
  }),

  cropRotation: router({
    recommend: protectedProcedure
      .input(z.object({ previousCrop: z.string().trim().min(1).max(80), soilType: z.string().trim().min(1).max(80), soilPh: z.number().min(3.5).max(10), irrigationLevel: z.string().trim().min(1).max(80), diseaseHistory: z.string().max(400).default(""), district: z.string().trim().min(1).max(80).default("Kolar") }))
      .mutation(({ input }) => recommendCropRotation(input)),
  }),

  cooperative: router({
    list: protectedProcedure.query(() => listCooperatives()),
    myGroups: protectedProcedure.query(({ ctx }) => getUserCooperatives(ctx.user.id)),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), description: z.string().trim().max(1000).default(""), district: z.string().trim().min(1).max(80).default("Kolar") })).mutation(({ ctx, input }) => createCooperative(ctx.user.id, input)),
    join: protectedProcedure.input(z.object({ coopId: z.number().int().positive() })).mutation(({ ctx, input }) => joinCooperative(input.coopId, ctx.user.id)),
    bulkPurchase: router({
      list: protectedProcedure.query(({ ctx }) => listBulkPurchaseRequests(ctx.user.id)),
      create: protectedProcedure.input(z.object({ coopId: z.number().int().positive(), itemName: z.string().trim().min(2).max(160), quantityKg: z.number().int().min(1).max(1000000), unitPrice: z.number().min(0).max(100000).default(0), preferredVendor: z.string().trim().max(160).nullable().optional() })).mutation(({ ctx, input }) => createBulkPurchaseRequest({ ...input, requestedBy: ctx.user.id, preferredVendor: input.preferredVendor ?? null })),
    }),
  }),

  traceability: router({
    list: protectedProcedure.query(({ ctx }) => listHarvestBatches(ctx.user.id)),
    create: protectedProcedure.input(z.object({ crop: z.string().trim().min(1).max(80), plotName: z.string().trim().min(1).max(120), harvestDate: z.string().min(6).max(20), quantityKg: z.number().int().min(1).max(1000000), qualityGrade: z.string().trim().min(1).max(16).default("A"), certifications: z.array(z.string().trim().max(80)).max(10).default([]) })).mutation(({ ctx, input }) => createHarvestBatch(ctx.user.id, input)),
    addEvent: protectedProcedure.input(z.object({ batchId: z.number().int().positive(), eventType: z.string().trim().min(1).max(48), location: z.string().trim().min(1).max(160), note: z.string().max(500).nullable().optional() })).mutation(({ input }) => addTraceabilityEvent(input.batchId, { eventType: input.eventType, location: input.location, note: input.note ?? null })),
  }),

  anomaly: router({
    list: protectedProcedure.query(({ ctx }) => listAnomalyEvents(ctx.user.id)),
    resolve: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const ok = await resolveAnomalyEvent(input.id, ctx.user.id);
      if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "Anomaly event not found." });
      return { success: true as const };
    }),
    detect: protectedProcedure.mutation(async ({ ctx }) => {
      const readings = await getLatestSensorReadings(ctx.user.id);
      if (!readings.length) return { detected: 0 };
      const anomalies = detectFarmAnomalies(readings.map((r) => ({ plotId: r.plotId, moisture: r.moisture, temperature: r.temperature, battery: r.battery, recordedAt: r.recordedAt })));
      for (const a of anomalies) {
        await createAnomalyEvent(ctx.user.id, a.plotId, a.anomalyType, a.severity, a.description);
      }
      return { detected: anomalies.length };
    }),
  }),

  finance: router({
    forecast: protectedProcedure.input(z.object({ crop: z.string().trim().min(1).max(80), plotName: z.string().trim().min(1).max(120), areaAcres: z.number().min(0.25).max(1000), season: z.string().trim().min(1).max(40) })).mutation(({ input }) => buildSeasonalFinancialForecast(input)),
  }),

  location: router({
    reverseGeocode: publicProcedure.input(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })).query(({ input }) => reverseGeocodeCoordinates(input.lat, input.lng)),
  }),
});

export type AppRouter = typeof appRouter;
