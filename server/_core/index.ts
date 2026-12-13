import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { scheduledIrrigationHandler } from "../scheduled";
import { iotIngestHandler } from "../iot";
import { bootstrapAdminIfConfigured, getDb } from "../db";
import { getPgSql } from "../pgStore";
import { attachWebSocketServer, getRealtimeStats, registerRealtimeRoutes } from "../realtime";
import { getSchedulerStatus, startBackgroundJobs } from "../scheduler";
import { createRateLimiter } from "./rateLimit";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=(self)");
    res.setHeader("X-Frame-Options", "DENY");
    const forwardedProto = req.headers["x-forwarded-proto"];
    const isHttps = req.protocol === "https" || (Array.isArray(forwardedProto) ? forwardedProto : forwardedProto?.split(",") ?? []).some((proto) => proto.trim().toLowerCase() === "https");
    if (isHttps) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 300, keyPrefix: "trpc" });
  const iotLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: "iot" });

  app.get("/api/health", async (_req, res) => {
    const mysqlDb = await getDb();
    const pgSql = await getPgSql();
    res.json({
      ok: true,
      service: "namma-rytha",
      database: mysqlDb ? "mysql" : pgSql ? "postgres" : "json-fallback",
      realtime: getRealtimeStats(),
      scheduler: getSchedulerStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerRealtimeRoutes(app);
  attachWebSocketServer(server);

  // tRPC API
  app.use(
    "/api/trpc",
    apiLimiter,
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  app.post("/api/scheduled/irrigation-alert", scheduledIrrigationHandler);
  app.post("/api/iot/ingest", iotLimiter, iotIngestHandler);
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  await bootstrapAdminIfConfigured();
  startBackgroundJobs();

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
