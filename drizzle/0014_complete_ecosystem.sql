ALTER TABLE `users`
  ADD COLUMN `passwordHash` varchar(256),
  ADD COLUMN `resetTokenHash` varchar(128),
  ADD COLUMN `resetTokenExpiresAt` timestamp,
  ADD COLUMN `isActive` boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE INDEX `users_email_idx` ON `users` (`email`);
--> statement-breakpoint
CREATE TABLE `farmer_profiles` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `district` varchar(80),
  `state` varchar(80) DEFAULT 'Karnataka',
  `primarySoilType` varchar(80) DEFAULT 'Red loam',
  `irrigationSource` varchar(80) DEFAULT 'Drip + Borewell',
  `totalAcres` double NOT NULL DEFAULT 0,
  `farmingExperienceYears` int DEFAULT 5,
  `preferredCrops` text,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `farmer_profiles_id` PRIMARY KEY(`id`),
  CONSTRAINT `farmer_profiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `farmer_profiles` ADD CONSTRAINT `farmer_profiles_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `farmer_profiles_user_idx` ON `farmer_profiles` (`userId`);
--> statement-breakpoint
CREATE TABLE `farms` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `name` varchar(140) NOT NULL,
  `location` varchar(180) NOT NULL,
  `district` varchar(80),
  `state` varchar(80) DEFAULT 'Karnataka',
  `latitude` varchar(32),
  `longitude` varchar(32),
  `totalAcres` double NOT NULL DEFAULT 1,
  `soilType` varchar(80) NOT NULL DEFAULT 'Red loam',
  `waterSource` varchar(80) NOT NULL DEFAULT 'Drip / Borewell',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `farms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `farms` ADD CONSTRAINT `farms_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `farms_user_idx` ON `farms` (`userId`);
--> statement-breakpoint
ALTER TABLE `plots`
  MODIFY COLUMN `areaAcres` double NOT NULL DEFAULT 1,
  ADD COLUMN `farmId` int,
  ADD COLUMN `irrigationMethod` varchar(48) DEFAULT 'drip',
  ADD COLUMN `boundaryGeoJson` text;
--> statement-breakpoint
ALTER TABLE `plots` ADD CONSTRAINT `plots_farmId_farms_id_fk` FOREIGN KEY (`farmId`) REFERENCES `farms`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `plots_farm_idx` ON `plots` (`farmId`);
--> statement-breakpoint
CREATE TABLE `crops` (
  `id` int AUTO_INCREMENT NOT NULL,
  `name` varchar(80) NOT NULL,
  `kannadaName` varchar(120),
  `hindiName` varchar(120),
  `season` varchar(48) NOT NULL DEFAULT 'Kharif / Rabi',
  `durationDays` int NOT NULL DEFAULT 105,
  `idealMoistureMin` int NOT NULL DEFAULT 38,
  `idealMoistureMax` int NOT NULL DEFAULT 72,
  `idealPhMin` double NOT NULL DEFAULT 6.0,
  `idealPhMax` double NOT NULL DEFAULT 7.2,
  `idealTempMin` int NOT NULL DEFAULT 18,
  `idealTempMax` int NOT NULL DEFAULT 32,
  `waterNeedMm` int NOT NULL DEFAULT 450,
  `baseYieldQPerAcre` double NOT NULL DEFAULT 25,
  `benchmarkPricePerQ` int NOT NULL DEFAULT 2500,
  `isActive` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `crops_id` PRIMARY KEY(`id`),
  CONSTRAINT `crops_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `cropCycles`
  ADD COLUMN `actualHarvestDate` timestamp,
  ADD COLUMN `actualYieldQ` double,
  ADD COLUMN `notes` text;
--> statement-breakpoint
CREATE TABLE `soil_readings` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `plotId` int NOT NULL,
  `nitrogenKgHa` int NOT NULL,
  `phosphorusKgHa` int NOT NULL,
  `potassiumKgHa` int NOT NULL,
  `ph` double NOT NULL,
  `ec` double DEFAULT 0.45,
  `organicCarbonPct` double DEFAULT 0.62,
  `moisturePct` int,
  `healthScore` int NOT NULL,
  `labName` varchar(140),
  `source` enum('lab','sensor','estimate') NOT NULL DEFAULT 'lab',
  `recordedAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `soil_readings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `soil_readings` ADD CONSTRAINT `soil_readings_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `soil_readings` ADD CONSTRAINT `soil_readings_plotId_plots_id_fk` FOREIGN KEY (`plotId`) REFERENCES `plots`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `soil_readings_plot_idx` ON `soil_readings` (`plotId`,`recordedAt`);
--> statement-breakpoint
CREATE INDEX `soil_readings_user_idx` ON `soil_readings` (`userId`,`recordedAt`);
--> statement-breakpoint
CREATE TABLE `iot_devices` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `plotId` int NOT NULL,
  `deviceName` varchar(120) NOT NULL,
  `deviceType` enum('esp32','soil_moisture','temp_humidity','water_level','pump_relay') NOT NULL DEFAULT 'esp32',
  `deviceToken` varchar(96) NOT NULL,
  `status` enum('online','offline','maintenance') NOT NULL DEFAULT 'offline',
  `batteryLevel` int NOT NULL DEFAULT 100,
  `firmwareVersion` varchar(32) DEFAULT 'v1.0.0',
  `isSimulated` boolean NOT NULL DEFAULT false,
  `lastSeenAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `iot_devices_id` PRIMARY KEY(`id`),
  CONSTRAINT `iot_devices_deviceToken_unique` UNIQUE(`deviceToken`)
);
--> statement-breakpoint
ALTER TABLE `iot_devices` ADD CONSTRAINT `iot_devices_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `iot_devices` ADD CONSTRAINT `iot_devices_plotId_plots_id_fk` FOREIGN KEY (`plotId`) REFERENCES `plots`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `iot_devices_user_idx` ON `iot_devices` (`userId`);
--> statement-breakpoint
CREATE INDEX `iot_devices_plot_idx` ON `iot_devices` (`plotId`);
--> statement-breakpoint
ALTER TABLE `sensorReadings`
  ADD COLUMN `deviceId` int,
  ADD COLUMN `waterLevel` int,
  ADD COLUMN `soilPh` double;
--> statement-breakpoint
ALTER TABLE `sensorReadings` ADD CONSTRAINT `sensorReadings_deviceId_iot_devices_id_fk` FOREIGN KEY (`deviceId`) REFERENCES `iot_devices`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `sensor_readings_user_idx` ON `sensorReadings` (`userId`,`recordedAt`);
--> statement-breakpoint
CREATE TABLE `weather_data` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int,
  `locationKey` varchar(64) NOT NULL,
  `latitude` double NOT NULL,
  `longitude` double NOT NULL,
  `temperature` int NOT NULL,
  `humidity` int NOT NULL,
  `rainProbability` int NOT NULL,
  `windSpeed` int NOT NULL,
  `et0DailyMm` double NOT NULL,
  `weatherCode` int NOT NULL,
  `alertLevel` enum('none','advisory','warning','severe') NOT NULL DEFAULT 'none',
  `summary` varchar(255),
  `source` enum('open-meteo','fallback') NOT NULL DEFAULT 'open-meteo',
  `fetchedAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `weather_data_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `weather_data_loc_idx` ON `weather_data` (`locationKey`,`fetchedAt`);
--> statement-breakpoint
CREATE TABLE `market_prices` (
  `id` int AUTO_INCREMENT NOT NULL,
  `commodity` varchar(80) NOT NULL,
  `mandi` varchar(140) NOT NULL,
  `district` varchar(80),
  `state` varchar(80),
  `minPrice` int,
  `maxPrice` int,
  `modalPrice` int NOT NULL,
  `changePct` double DEFAULT 0,
  `arrivalDate` varchar(32),
  `source` enum('ceda-agmarknet','data-gov-in','fallback') NOT NULL DEFAULT 'fallback',
  `recordedAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `market_prices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `market_prices_commodity_idx` ON `market_prices` (`commodity`,`recordedAt`);
--> statement-breakpoint
ALTER TABLE `cropDiagnosisHistory`
  ADD COLUMN `symptoms` text,
  ADD COLUMN `immediateActionsJson` text,
  ADD COLUMN `preventionStepsJson` text,
  ADD COLUMN `providerMode` varchar(32) DEFAULT 'agronomic-fallback';
--> statement-breakpoint
CREATE INDEX `crop_diagnosis_user_idx` ON `cropDiagnosisHistory` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `ai_conversations` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `title` varchar(160) NOT NULL,
  `language` varchar(24) NOT NULL DEFAULT 'English',
  `cropContext` varchar(80),
  `plotId` int,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `ai_conversations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `ai_conversations` ADD CONSTRAINT `ai_conversations_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `ai_conversations_user_idx` ON `ai_conversations` (`userId`,`updatedAt`);
--> statement-breakpoint
CREATE TABLE `ai_messages` (
  `id` int AUTO_INCREMENT NOT NULL,
  `conversationId` int NOT NULL,
  `userId` int NOT NULL,
  `role` enum('user','assistant') NOT NULL,
  `content` text NOT NULL,
  `imageUrl` varchar(512),
  `providerMode` varchar(32) DEFAULT 'agronomic-fallback',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `ai_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `ai_messages` ADD CONSTRAINT `ai_messages_conversationId_ai_conversations_id_fk` FOREIGN KEY (`conversationId`) REFERENCES `ai_conversations`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `ai_messages` ADD CONSTRAINT `ai_messages_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `ai_messages_conv_idx` ON `ai_messages` (`conversationId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `irrigation_schedules` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `plotId` int NOT NULL,
  `crop` varchar(80) NOT NULL,
  `growthStage` varchar(80) NOT NULL DEFAULT 'Flowering',
  `minMoistureThreshold` int NOT NULL DEFAULT 38,
  `targetMoisture` int NOT NULL DEFAULT 55,
  `preferredWindow` varchar(64) NOT NULL DEFAULT '06:00 - 07:30',
  `durationMinutes` int NOT NULL DEFAULT 35,
  `autoHoldOnRain` boolean NOT NULL DEFAULT true,
  `pumpAuthorized` boolean NOT NULL DEFAULT false,
  `safetyMaxMoisture` int NOT NULL DEFAULT 78,
  `isActive` boolean NOT NULL DEFAULT true,
  `lastTriggeredAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `irrigation_schedules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `irrigation_schedules` ADD CONSTRAINT `irrigation_schedules_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `irrigation_schedules` ADD CONSTRAINT `irrigation_schedules_plotId_plots_id_fk` FOREIGN KEY (`plotId`) REFERENCES `plots`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `irrigation_schedules_user_idx` ON `irrigation_schedules` (`userId`);
--> statement-breakpoint
CREATE INDEX `irrigation_schedules_plot_idx` ON `irrigation_schedules` (`plotId`);
--> statement-breakpoint
CREATE TABLE `irrigation_history` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `plotId` int NOT NULL,
  `scheduleId` int,
  `method` enum('drip','sprinkler','flood','manual') NOT NULL DEFAULT 'drip',
  `litersApplied` int NOT NULL,
  `durationMinutes` int NOT NULL DEFAULT 30,
  `triggeredBy` enum('farmer_manual','schedule','water_log') NOT NULL DEFAULT 'farmer_manual',
  `moistureBefore` int,
  `moistureAfter` int,
  `status` enum('completed','cancelled','blocked_safety') NOT NULL DEFAULT 'completed',
  `safetyNote` varchar(255),
  `irrigatedAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `irrigation_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `irrigation_history` ADD CONSTRAINT `irrigation_history_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `irrigation_history` ADD CONSTRAINT `irrigation_history_plotId_plots_id_fk` FOREIGN KEY (`plotId`) REFERENCES `plots`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `irrigation_history_user_idx` ON `irrigation_history` (`userId`,`irrigatedAt`);
--> statement-breakpoint
CREATE INDEX `irrigation_history_plot_idx` ON `irrigation_history` (`plotId`,`irrigatedAt`);
--> statement-breakpoint
ALTER TABLE `farmExpenses` ADD COLUMN `notes` text;
--> statement-breakpoint
CREATE TABLE `crop_recommendations` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `plotId` int,
  `category` enum('crop_selection','fertilizer','irrigation','pest','rotation') NOT NULL,
  `crop` varchar(80) NOT NULL,
  `title` varchar(180) NOT NULL,
  `summary` text NOT NULL,
  `detailsJson` text,
  `confidence` int DEFAULT 80,
  `source` varchar(64) DEFAULT 'agronomy-engine',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `crop_recommendations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `crop_recommendations` ADD CONSTRAINT `crop_recommendations_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `crop_recommendations_user_idx` ON `crop_recommendations` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `notifications` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `category` enum('weather','disease','low_moisture','irrigation','market_price','harvest','sensor_connectivity','announcement') NOT NULL,
  `severity` enum('info','warning','critical') NOT NULL DEFAULT 'info',
  `title` varchar(160) NOT NULL,
  `message` text NOT NULL,
  `actionView` varchar(80),
  `isRead` boolean NOT NULL DEFAULT false,
  `readAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `notifications_user_idx` ON `notifications` (`userId`,`isRead`,`createdAt`);
--> statement-breakpoint
ALTER TABLE `communityPosts`
  MODIFY COLUMN `mediaType` enum('image','video','none') NOT NULL DEFAULT 'image',
  MODIFY COLUMN `mediaUrl` varchar(512) NOT NULL DEFAULT '',
  MODIFY COLUMN `mediaKey` varchar(512) NOT NULL DEFAULT '',
  ADD COLUMN `postType` enum('photo','reel','question','knowledge','success_story') NOT NULL DEFAULT 'photo',
  ADD COLUMN `cropTag` varchar(80),
  ADD COLUMN `moderationStatus` enum('active','flagged','removed') NOT NULL DEFAULT 'active';
--> statement-breakpoint
CREATE TABLE `community_reports` (
  `id` int AUTO_INCREMENT NOT NULL,
  `postId` int NOT NULL,
  `reporterUserId` int NOT NULL,
  `reason` varchar(255) NOT NULL,
  `status` enum('pending','dismissed','removed') NOT NULL DEFAULT 'pending',
  `reviewedBy` int,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `resolvedAt` timestamp,
  CONSTRAINT `community_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `community_reports` ADD CONSTRAINT `community_reports_postId_communityPosts_id_fk` FOREIGN KEY (`postId`) REFERENCES `communityPosts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `community_reports_status_idx` ON `community_reports` (`status`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `farmer_follows` (
  `id` int AUTO_INCREMENT NOT NULL,
  `followerId` int NOT NULL,
  `followingId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `farmer_follows_id` PRIMARY KEY(`id`),
  CONSTRAINT `farmer_follow_unique` UNIQUE(`followerId`,`followingId`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int,
  `actorRole` varchar(24) NOT NULL DEFAULT 'user',
  `action` varchar(120) NOT NULL,
  `resourceType` varchar(80) NOT NULL,
  `resourceId` varchar(64),
  `status` enum('success','failure','blocked') NOT NULL DEFAULT 'success',
  `metadataJson` text,
  `ipAddress` varchar(64),
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `audit_logs_user_idx` ON `audit_logs` (`userId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `audit_logs_action_idx` ON `audit_logs` (`action`,`createdAt`);
