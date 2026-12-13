import { boolean, double, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * 1. Core user table backing authentication & RBAC.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  passwordHash: varchar("passwordHash", { length: 256 }),
  resetTokenHash: varchar("resetTokenHash", { length: 128 }),
  resetTokenExpiresAt: timestamp("resetTokenExpiresAt"),
  isActive: boolean("isActive").default(true).notNull(),
  farmLocation: varchar("farmLocation", { length: 160 }),
  preferredLanguage: varchar("preferredLanguage", { length: 16 }).default("English").notNull(),
  avatarUrl: varchar("avatarUrl", { length: 512 }),
  phoneNumber: varchar("phoneNumber", { length: 32 }),
  notificationChannel: mysqlEnum("notificationChannel", ["in_app", "sms", "whatsapp"]).default("in_app").notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, (table) => ({
  emailIdx: index("users_email_idx").on(table.email),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * 2. Farmer profiles with agronomic & regional metadata.
 */
export const farmerProfiles = mysqlTable("farmer_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }).unique(),
  district: varchar("district", { length: 80 }),
  state: varchar("state", { length: 80 }).default("Karnataka"),
  primarySoilType: varchar("primarySoilType", { length: 80 }).default("Red loam"),
  irrigationSource: varchar("irrigationSource", { length: 80 }).default("Drip + Borewell"),
  totalAcres: double("totalAcres").default(0).notNull(),
  farmingExperienceYears: int("farmingExperienceYears").default(5),
  preferredCrops: text("preferredCrops"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("farmer_profiles_user_idx").on(table.userId),
}));

export type FarmerProfileRecord = typeof farmerProfiles.$inferSelect;
export type InsertFarmerProfile = typeof farmerProfiles.$inferInsert;

/**
 * 3. Farms registered by farmers.
 */
export const farms = mysqlTable("farms", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 140 }).notNull(),
  location: varchar("location", { length: 180 }).notNull(),
  district: varchar("district", { length: 80 }),
  state: varchar("state", { length: 80 }).default("Karnataka"),
  latitude: varchar("latitude", { length: 32 }),
  longitude: varchar("longitude", { length: 32 }),
  totalAcres: double("totalAcres").default(1).notNull(),
  soilType: varchar("soilType", { length: 80 }).default("Red loam").notNull(),
  waterSource: varchar("waterSource", { length: 80 }).default("Drip / Borewell").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("farms_user_idx").on(table.userId),
}));

export type Farm = typeof farms.$inferSelect;
export type InsertFarm = typeof farms.$inferInsert;

/**
 * 4. Individual farm plots (farm_plots / plots).
 */
export const plots = mysqlTable("plots", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  farmId: int("farmId").references(() => farms.id, { onDelete: "set null" }),
  name: varchar("name", { length: 120 }).notNull(),
  crop: varchar("crop", { length: 80 }).notNull(),
  areaAcres: double("areaAcres").notNull().default(1),
  soilType: varchar("soilType", { length: 80 }).notNull().default("Loamy"),
  growthStage: varchar("growthStage", { length: 80 }).notNull().default("Seedling"),
  irrigationMethod: varchar("irrigationMethod", { length: 48 }).default("drip"),
  latitude: varchar("latitude", { length: 32 }),
  longitude: varchar("longitude", { length: 32 }),
  boundaryGeoJson: text("boundaryGeoJson"),
  ingestToken: varchar("ingestToken", { length: 96 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("plots_user_idx").on(table.userId),
  farmIdx: index("plots_farm_idx").on(table.farmId),
}));

export const farmPlots = plots;
export type Plot = typeof plots.$inferSelect;
export type InsertPlot = typeof plots.$inferInsert;

/**
 * 5. Master agricultural crops catalog (admin-managed + seeded).
 */
export const crops = mysqlTable("crops", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 80 }).notNull().unique(),
  kannadaName: varchar("kannadaName", { length: 120 }),
  hindiName: varchar("hindiName", { length: 120 }),
  season: varchar("season", { length: 48 }).default("Kharif / Rabi").notNull(),
  durationDays: int("durationDays").default(105).notNull(),
  idealMoistureMin: int("idealMoistureMin").default(38).notNull(),
  idealMoistureMax: int("idealMoistureMax").default(72).notNull(),
  idealPhMin: double("idealPhMin").default(6.0).notNull(),
  idealPhMax: double("idealPhMax").default(7.2).notNull(),
  idealTempMin: int("idealTempMin").default(18).notNull(),
  idealTempMax: int("idealTempMax").default(32).notNull(),
  waterNeedMm: int("waterNeedMm").default(450).notNull(),
  baseYieldQPerAcre: double("baseYieldQPerAcre").default(25).notNull(),
  benchmarkPricePerQ: int("benchmarkPricePerQ").default(2500).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CropRecord = typeof crops.$inferSelect;
export type InsertCropRecord = typeof crops.$inferInsert;

/**
 * 6. Crop cycles & seasonal calendar.
 */
export const cropCycles = mysqlTable("cropCycles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  crop: varchar("crop", { length: 80 }).notNull(),
  sowingDate: timestamp("sowingDate").notNull(),
  expectedHarvestDate: timestamp("expectedHarvestDate").notNull(),
  actualHarvestDate: timestamp("actualHarvestDate"),
  actualYieldQ: double("actualYieldQ"),
  notes: text("notes"),
  status: mysqlEnum("status", ["planned", "active", "harvested"]).default("active").notNull(),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("crop_cycles_user_idx").on(table.userId, table.status),
  scheduleIdx: index("crop_cycles_schedule_idx").on(table.scheduleCronTaskUid),
}));

export type CropCycle = typeof cropCycles.$inferSelect;
export type InsertCropCycle = typeof cropCycles.$inferInsert;

/**
 * 7. Soil readings (NPK, pH, EC, organic carbon).
 */
export const soilReadings = mysqlTable("soil_readings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  nitrogenKgHa: int("nitrogenKgHa").notNull(),
  phosphorusKgHa: int("phosphorusKgHa").notNull(),
  potassiumKgHa: int("potassiumKgHa").notNull(),
  ph: double("ph").notNull(),
  ec: double("ec").default(0.45),
  organicCarbonPct: double("organicCarbonPct").default(0.62),
  moisturePct: int("moisturePct"),
  healthScore: int("healthScore").notNull(),
  labName: varchar("labName", { length: 140 }),
  source: mysqlEnum("source", ["lab", "sensor", "estimate"]).default("lab").notNull(),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
}, (table) => ({
  plotIdx: index("soil_readings_plot_idx").on(table.plotId, table.recordedAt),
  userIdx: index("soil_readings_user_idx").on(table.userId, table.recordedAt),
}));

export type SoilReading = typeof soilReadings.$inferSelect;
export type InsertSoilReading = typeof soilReadings.$inferInsert;

/**
 * 8. Registered IoT devices (ESP32, soil moisture, DHT22, water level, pump relay).
 */
export const iotDevices = mysqlTable("iot_devices", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  deviceName: varchar("deviceName", { length: 120 }).notNull(),
  deviceType: mysqlEnum("deviceType", ["esp32", "soil_moisture", "temp_humidity", "water_level", "pump_relay"]).default("esp32").notNull(),
  deviceToken: varchar("deviceToken", { length: 96 }).notNull().unique(),
  status: mysqlEnum("status", ["online", "offline", "maintenance"]).default("offline").notNull(),
  batteryLevel: int("batteryLevel").default(100).notNull(),
  firmwareVersion: varchar("firmwareVersion", { length: 32 }).default("v1.0.0"),
  isSimulated: boolean("isSimulated").default(false).notNull(),
  lastSeenAt: timestamp("lastSeenAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("iot_devices_user_idx").on(table.userId),
  plotIdx: index("iot_devices_plot_idx").on(table.plotId),
}));

export type IotDevice = typeof iotDevices.$inferSelect;
export type InsertIotDevice = typeof iotDevices.$inferInsert;

/**
 * 9. Sensor telemetry readings (hardware & simulated clearly separated).
 */
export const sensorReadings = mysqlTable("sensorReadings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  deviceId: int("deviceId").references(() => iotDevices.id, { onDelete: "set null" }),
  moisture: int("moisture").notNull(),
  temperature: int("temperature").notNull(),
  humidity: int("humidity").notNull(),
  waterLevel: int("waterLevel"),
  battery: int("battery").notNull().default(100),
  source: mysqlEnum("source", ["sensor", "simulated"]).default("simulated").notNull(),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
}, (table) => ({
  plotIdx: index("sensor_readings_plot_idx").on(table.plotId, table.recordedAt),
  userIdx: index("sensor_readings_user_idx").on(table.userId, table.recordedAt),
}));

export type SensorReading = typeof sensorReadings.$inferSelect;
export type InsertSensorReading = typeof sensorReadings.$inferInsert;

/**
 * 10. Weather data snapshots & extreme weather alerts.
 */
export const weatherData = mysqlTable("weather_data", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").references(() => users.id, { onDelete: "set null" }),
  locationKey: varchar("locationKey", { length: 64 }).notNull(),
  latitude: double("latitude").notNull(),
  longitude: double("longitude").notNull(),
  temperature: int("temperature").notNull(),
  humidity: int("humidity").notNull(),
  rainProbability: int("rainProbability").notNull(),
  windSpeed: int("windSpeed").notNull(),
  et0DailyMm: double("et0DailyMm").notNull(),
  weatherCode: int("weatherCode").notNull(),
  alertLevel: mysqlEnum("alertLevel", ["none", "advisory", "warning", "severe"]).default("none").notNull(),
  summary: varchar("summary", { length: 255 }),
  source: mysqlEnum("source", ["open-meteo", "fallback"]).default("open-meteo").notNull(),
  fetchedAt: timestamp("fetchedAt").defaultNow().notNull(),
}, (table) => ({
  locIdx: index("weather_data_loc_idx").on(table.locationKey, table.fetchedAt),
}));

export type WeatherDataRecord = typeof weatherData.$inferSelect;
export type InsertWeatherData = typeof weatherData.$inferInsert;

/**
 * 11. Agricultural market prices (live, cached, and benchmark snapshots).
 */
export const marketPrices = mysqlTable("market_prices", {
  id: int("id").autoincrement().primaryKey(),
  commodity: varchar("commodity", { length: 80 }).notNull(),
  mandi: varchar("mandi", { length: 140 }).notNull(),
  district: varchar("district", { length: 80 }),
  state: varchar("state", { length: 80 }),
  minPrice: int("minPrice"),
  maxPrice: int("maxPrice"),
  modalPrice: int("modalPrice").notNull(),
  changePct: double("changePct").default(0),
  arrivalDate: varchar("arrivalDate", { length: 32 }),
  source: mysqlEnum("source", ["ceda-agmarknet", "data-gov-in", "fallback"]).default("fallback").notNull(),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
}, (table) => ({
  commodityIdx: index("market_prices_commodity_idx").on(table.commodity, table.recordedAt),
}));

export type MarketPriceRecord = typeof marketPrices.$inferSelect;
export type InsertMarketPrice = typeof marketPrices.$inferInsert;

/**
 * 12. Crop disease detections & diagnosis history.
 */
export const cropDiagnosisHistory = mysqlTable("cropDiagnosisHistory", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotName: varchar("plotName", { length: 120 }).notNull(),
  crop: varchar("crop", { length: 80 }).notNull(),
  imageKey: varchar("imageKey", { length: 512 }).notNull(),
  likelyCondition: varchar("likelyCondition", { length: 255 }).notNull(),
  category: mysqlEnum("category", ["disease", "pest", "nutrient_deficiency", "healthy", "unknown"]).notNull(),
  confidence: int("confidence").notNull(),
  severity: mysqlEnum("severity", ["low", "moderate", "high", "unknown"]).notNull(),
  symptoms: text("symptoms"),
  explanation: text("explanation").notNull(),
  immediateActionsJson: text("immediateActionsJson"),
  preventionStepsJson: text("preventionStepsJson"),
  providerMode: varchar("providerMode", { length: 32 }).default("agronomic-fallback"),
  needsAgronomist: int("needsAgronomist").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("crop_diagnosis_user_idx").on(table.userId, table.createdAt),
}));

export const diseaseDetections = cropDiagnosisHistory;
export type CropDiagnosisHistory = typeof cropDiagnosisHistory.$inferSelect;
export type InsertCropDiagnosisHistory = typeof cropDiagnosisHistory.$inferInsert;

/**
 * 13 & 14. AI Assistant Conversations & Messages.
 */
export const aiConversations = mysqlTable("ai_conversations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 160 }).notNull(),
  language: varchar("language", { length: 24 }).default("English").notNull(),
  cropContext: varchar("cropContext", { length: 80 }),
  plotId: int("plotId").references(() => plots.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("ai_conversations_user_idx").on(table.userId, table.updatedAt),
}));

export type AiConversation = typeof aiConversations.$inferSelect;
export type InsertAiConversation = typeof aiConversations.$inferInsert;

export const aiMessages = mysqlTable("ai_messages", {
  id: int("id").autoincrement().primaryKey(),
  conversationId: int("conversationId").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: mysqlEnum("role", ["user", "assistant"]).notNull(),
  content: text("content").notNull(),
  imageUrl: varchar("imageUrl", { length: 512 }),
  providerMode: varchar("providerMode", { length: 32 }).default("agronomic-fallback"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  convIdx: index("ai_messages_conv_idx").on(table.conversationId, table.createdAt),
}));

export type AiMessage = typeof aiMessages.$inferSelect;
export type InsertAiMessage = typeof aiMessages.$inferInsert;

/**
 * 15 & 16. Smart Irrigation Schedules & Irrigation History.
 */
export const irrigationSchedules = mysqlTable("irrigation_schedules", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  crop: varchar("crop", { length: 80 }).notNull(),
  growthStage: varchar("growthStage", { length: 80 }).default("Flowering").notNull(),
  minMoistureThreshold: int("minMoistureThreshold").default(38).notNull(),
  targetMoisture: int("targetMoisture").default(55).notNull(),
  preferredWindow: varchar("preferredWindow", { length: 64 }).default("06:00 - 07:30").notNull(),
  durationMinutes: int("durationMinutes").default(35).notNull(),
  autoHoldOnRain: boolean("autoHoldOnRain").default(true).notNull(),
  pumpAuthorized: boolean("pumpAuthorized").default(false).notNull(),
  safetyMaxMoisture: int("safetyMaxMoisture").default(78).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  lastTriggeredAt: timestamp("lastTriggeredAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdx: index("irrigation_schedules_user_idx").on(table.userId),
  plotIdx: index("irrigation_schedules_plot_idx").on(table.plotId),
}));

export type IrrigationSchedule = typeof irrigationSchedules.$inferSelect;
export type InsertIrrigationSchedule = typeof irrigationSchedules.$inferInsert;

export const irrigationHistory = mysqlTable("irrigation_history", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").notNull().references(() => plots.id, { onDelete: "cascade" }),
  scheduleId: int("scheduleId").references(() => irrigationSchedules.id, { onDelete: "set null" }),
  method: mysqlEnum("method", ["drip", "sprinkler", "flood", "manual"]).default("drip").notNull(),
  litersApplied: int("litersApplied").notNull(),
  durationMinutes: int("durationMinutes").default(30).notNull(),
  triggeredBy: mysqlEnum("triggeredBy", ["farmer_manual", "schedule", "water_log"]).default("farmer_manual").notNull(),
  moistureBefore: int("moistureBefore"),
  moistureAfter: int("moistureAfter"),
  status: mysqlEnum("status", ["completed", "cancelled", "blocked_safety"]).default("completed").notNull(),
  safetyNote: varchar("safetyNote", { length: 255 }),
  irrigatedAt: timestamp("irrigatedAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("irrigation_history_user_idx").on(table.userId, table.irrigatedAt),
  plotIdx: index("irrigation_history_plot_idx").on(table.plotId, table.irrigatedAt),
}));

export type IrrigationHistoryRecord = typeof irrigationHistory.$inferSelect;
export type InsertIrrigationHistory = typeof irrigationHistory.$inferInsert;

/**
 * 17. Farm Expenses & Sales.
 */
export const farmExpenses = mysqlTable("farmExpenses", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").references(() => plots.id, { onDelete: "set null" }),
  category: varchar("category", { length: 80 }).notNull(),
  label: varchar("label", { length: 160 }).notNull(),
  amount: int("amount").notNull(),
  notes: text("notes"),
  occurredAt: timestamp("occurredAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("farm_expenses_user_idx").on(table.userId, table.occurredAt),
}));

export type FarmExpense = typeof farmExpenses.$inferSelect;
export type InsertFarmExpense = typeof farmExpenses.$inferInsert;

export const farmSales = mysqlTable("farmSales", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").references(() => plots.id, { onDelete: "set null" }),
  crop: varchar("crop", { length: 80 }).notNull(),
  quantityKg: int("quantityKg").notNull(),
  pricePerQuintal: int("pricePerQuintal").notNull(),
  totalAmount: int("totalAmount").notNull(),
  soldAt: timestamp("soldAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("farm_sales_user_idx").on(table.userId, table.soldAt),
}));

export type FarmSale = typeof farmSales.$inferSelect;
export type InsertFarmSale = typeof farmSales.$inferInsert;

/**
 * 18. Saved Crop & Agronomic Recommendations.
 */
export const cropRecommendations = mysqlTable("crop_recommendations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").references(() => plots.id, { onDelete: "set null" }),
  category: mysqlEnum("category", ["crop_selection", "fertilizer", "irrigation", "pest", "rotation"]).notNull(),
  crop: varchar("crop", { length: 80 }).notNull(),
  title: varchar("title", { length: 180 }).notNull(),
  summary: text("summary").notNull(),
  detailsJson: text("detailsJson"),
  confidence: int("confidence").default(80),
  source: varchar("source", { length: 64 }).default("agronomy-engine"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("crop_recommendations_user_idx").on(table.userId, table.createdAt),
}));

export type CropRecommendation = typeof cropRecommendations.$inferSelect;
export type InsertCropRecommendation = typeof cropRecommendations.$inferInsert;

/**
 * 19. In-App Notifications Center & Delivery Logs.
 */
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  category: mysqlEnum("category", [
    "weather",
    "disease",
    "low_moisture",
    "irrigation",
    "market_price",
    "harvest",
    "sensor_connectivity",
    "announcement",
  ]).notNull(),
  severity: mysqlEnum("severity", ["info", "warning", "critical"]).default("info").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  message: text("message").notNull(),
  actionView: varchar("actionView", { length: 80 }),
  isRead: boolean("isRead").default(false).notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("notifications_user_idx").on(table.userId, table.isRead, table.createdAt),
}));

export type NotificationRecord = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

export const notificationDeliveryLogs = mysqlTable("notificationDeliveryLogs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  channel: mysqlEnum("channel", ["sms", "whatsapp"]).notNull(),
  status: mysqlEnum("status", ["delivered", "failed"]).notNull(),
  recipient: varchar("recipient", { length: 32 }).notNull(),
  message: varchar("message", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({ userIdx: index("notification_logs_user_idx").on(table.userId, table.createdAt) }));

export type NotificationDeliveryLog = typeof notificationDeliveryLogs.$inferSelect;
export type InsertNotificationDeliveryLog = typeof notificationDeliveryLogs.$inferInsert;

export const signInHistory = mysqlTable("signInHistory", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  method: varchar("method", { length: 64 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({ userIdx: index("sign_in_history_user_idx").on(table.userId, table.createdAt) }));

export type SignInHistory = typeof signInHistory.$inferSelect;
export type InsertSignInHistory = typeof signInHistory.$inferInsert;

export const agronomistReviewRequests = mysqlTable("agronomistReviewRequests", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  imageKey: varchar("imageKey", { length: 512 }).notNull(),
  crop: varchar("crop", { length: 80 }).notNull(),
  aiCondition: varchar("aiCondition", { length: 255 }),
  aiConfidence: int("aiConfidence"),
  farmerNote: text("farmerNote"),
  agronomistReply: text("agronomistReply"),
  repliedAt: timestamp("repliedAt"),
  readAt: timestamp("readAt"),
  status: mysqlEnum("status", ["requested", "assigned", "resolved"]).default("requested").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AgronomistReviewRequest = typeof agronomistReviewRequests.$inferSelect;
export type InsertAgronomistReviewRequest = typeof agronomistReviewRequests.$inferInsert;

export const farmTasks = mysqlTable("farmTasks", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  plotId: int("plotId").references(() => plots.id, { onDelete: "set null" }),
  cycleId: int("cycleId").references(() => cropCycles.id, { onDelete: "set null" }),
  title: varchar("title", { length: 160 }).notNull(),
  detail: text("detail"),
  dueDate: timestamp("dueDate").notNull(),
  completedAt: timestamp("completedAt"),
  status: mysqlEnum("status", ["pending", "completed"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({ userIdx: index("farm_tasks_user_idx").on(table.userId, table.dueDate) }));

export type FarmTask = typeof farmTasks.$inferSelect;
export type InsertFarmTask = typeof farmTasks.$inferInsert;

/**
 * 20, 21, 22. Farmer Community Posts, Likes, Comments, Follows & Moderation Reports.
 */
export const communityPosts = mysqlTable("communityPosts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: mysqlEnum("kind", ["post", "reel"]).notNull().default("post"),
  postType: mysqlEnum("postType", ["photo", "reel", "question", "knowledge", "success_story"]).default("photo").notNull(),
  cropTag: varchar("cropTag", { length: 80 }),
  mediaType: mysqlEnum("mediaType", ["image", "video", "none"]).notNull().default("image"),
  mediaUrl: varchar("mediaUrl", { length: 512 }).notNull().default(""),
  mediaKey: varchar("mediaKey", { length: 512 }).notNull().default(""),
  caption: text("caption"),
  moderationStatus: mysqlEnum("moderationStatus", ["active", "flagged", "removed"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  feedIdx: index("community_posts_feed_idx").on(table.kind, table.createdAt),
  userIdx: index("community_posts_user_idx").on(table.userId, table.createdAt),
}));

export const farmerCommunityPosts = communityPosts;
export type CommunityPost = typeof communityPosts.$inferSelect;
export type InsertCommunityPost = typeof communityPosts.$inferInsert;

export const communityPostLikes = mysqlTable("communityPostLikes", {
  id: int("id").autoincrement().primaryKey(),
  postId: int("postId").notNull().references(() => communityPosts.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  uniqueLike: uniqueIndex("community_post_like_unique").on(table.postId, table.userId),
  postIdx: index("community_post_likes_post_idx").on(table.postId),
}));

export const communityLikes = communityPostLikes;

export const communityComments = mysqlTable("communityComments", {
  id: int("id").autoincrement().primaryKey(),
  postId: int("postId").notNull().references(() => communityPosts.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: varchar("body", { length: 500 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({ postIdx: index("community_comments_post_idx").on(table.postId, table.createdAt) }));

export type CommunityComment = typeof communityComments.$inferSelect;

export const communityReports = mysqlTable("community_reports", {
  id: int("id").autoincrement().primaryKey(),
  postId: int("postId").notNull().references(() => communityPosts.id, { onDelete: "cascade" }),
  reporterUserId: int("reporterUserId").notNull().references(() => users.id, { onDelete: "cascade" }),
  reason: varchar("reason", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "dismissed", "removed"]).default("pending").notNull(),
  reviewedBy: int("reviewedBy").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  resolvedAt: timestamp("resolvedAt"),
}, (table) => ({
  statusIdx: index("community_reports_status_idx").on(table.status, table.createdAt),
}));

export type CommunityReport = typeof communityReports.$inferSelect;

export const farmerFollows = mysqlTable("farmer_follows", {
  id: int("id").autoincrement().primaryKey(),
  followerId: int("followerId").notNull().references(() => users.id, { onDelete: "cascade" }),
  followingId: int("followingId").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  uniqueFollow: uniqueIndex("farmer_follow_unique").on(table.followerId, table.followingId),
}));

/**
 * 23. Agricultural Announcements.
 */
export const announcements = mysqlTable("announcements", {
  id: int("id").autoincrement().primaryKey(),
  createdBy: int("createdBy").notNull().references(() => users.id),
  title: varchar("title", { length: 120 }).notNull(),
  message: text("message").notNull(),
  ctaLabel: varchar("ctaLabel", { length: 40 }).notNull().default("Learn more"),
  targetView: varchar("targetView", { length: 80 }).notNull().default("Community"),
  tone: mysqlEnum("tone", ["green", "amber", "blue"]).notNull().default("green"),
  status: mysqlEnum("status", ["draft", "published", "archived"]).notNull().default("draft"),
  targetCrop: varchar("targetCrop", { length: 80 }),
  targetLocation: varchar("targetLocation", { length: 160 }),
  publishAt: timestamp("publishAt").notNull(),
  expireAt: timestamp("expireAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  statusIdx: index("announcements_status_idx").on(table.status, table.publishAt, table.expireAt),
  targetIdx: index("announcements_target_idx").on(table.targetCrop, table.targetLocation),
}));

export const agriculturalAnnouncements = announcements;
export type Announcement = typeof announcements.$inferSelect;
export type InsertAnnouncement = typeof announcements.$inferInsert;

export const announcementTranslations = mysqlTable("announcementTranslations", {
  id: int("id").autoincrement().primaryKey(),
  announcementId: int("announcementId").notNull().references(() => announcements.id, { onDelete: "cascade" }),
  language: mysqlEnum("language", ["Kannada", "Hindi"]).notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  message: text("message").notNull(),
  ctaLabel: varchar("ctaLabel", { length: 40 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  uniqueLanguage: uniqueIndex("announcement_translation_unique").on(table.announcementId, table.language),
  announcementIdx: index("announcement_translation_announcement_idx").on(table.announcementId),
}));

export type AnnouncementTranslation = typeof announcementTranslations.$inferSelect;
export type InsertAnnouncementTranslation = typeof announcementTranslations.$inferInsert;

export const announcementEvents = mysqlTable("announcementEvents", {
  id: int("id").autoincrement().primaryKey(),
  announcementId: int("announcementId").notNull().references(() => announcements.id, { onDelete: "cascade" }),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: mysqlEnum("eventType", ["view", "cta_click"]).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  announcementEventIdx: index("announcement_events_announcement_idx").on(table.announcementId, table.eventType, table.createdAt),
  userEventIdx: index("announcement_events_user_idx").on(table.userId, table.createdAt),
}));

export type AnnouncementEvent = typeof announcementEvents.$inferSelect;
export type InsertAnnouncementEvent = typeof announcementEvents.$inferInsert;

/**
 * 24. Audit Logs for security, admin actions, irrigation safety, and platform health.
 */
export const auditLogs = mysqlTable("audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").references(() => users.id, { onDelete: "set null" }),
  actorRole: varchar("actorRole", { length: 24 }).default("user").notNull(),
  action: varchar("action", { length: 120 }).notNull(),
  resourceType: varchar("resourceType", { length: 80 }).notNull(),
  resourceId: varchar("resourceId", { length: 64 }),
  status: mysqlEnum("status", ["success", "failure", "blocked"]).default("success").notNull(),
  metadataJson: text("metadataJson"),
  ipAddress: varchar("ipAddress", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userIdx: index("audit_logs_user_idx").on(table.userId, table.createdAt),
  actionIdx: index("audit_logs_action_idx").on(table.action, table.createdAt),
}));

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;
