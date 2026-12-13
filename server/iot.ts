import type { Request, Response } from "express";
import { addSensorReading, getOwnedPlot, getPlotByIngestToken } from "./db";
import { createNotification, getIotDeviceByToken, markIotDeviceSeen } from "./ecosystemStore";
import { emitRealtimeEvent } from "./realtime";

export async function iotIngestHandler(req: Request, res: Response) {
  const bearer = req.header("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const token = (req.header("x-iot-device-token") || bearer || "").trim();
  if (!token || token.length < 24) {
    return res.status(401).json({ error: "missing-or-invalid-device-token" });
  }

  const device = await getIotDeviceByToken(token);
  const legacyPlot = device ? undefined : await getPlotByIngestToken(token);
  if (!device && !legacyPlot) {
    return res.status(401).json({ error: "invalid-device-token" });
  }

  const userId = Number(device ? device.userId : legacyPlot!.userId);
  const plotId = Number(device ? device.plotId : legacyPlot!.id);
  const plot = legacyPlot ?? (await getOwnedPlot(userId, plotId));
  if (!plot) {
    return res.status(404).json({ error: "plot-not-found" });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const moisture = Number(body.moisture);
  const temperature = Number(body.temperature);
  const humidity = Number(body.humidity);
  const battery = Number(body.battery ?? body.batteryLevel ?? 100);
  const waterLevel = body.waterLevel !== undefined && body.waterLevel !== null ? Number(body.waterLevel) : null;

  if (
    !Number.isFinite(moisture) ||
    moisture < 0 ||
    moisture > 100 ||
    !Number.isFinite(temperature) ||
    temperature < -30 ||
    temperature > 70 ||
    !Number.isFinite(humidity) ||
    humidity < 0 ||
    humidity > 100 ||
    !Number.isFinite(battery) ||
    battery < 0 ||
    battery > 100 ||
    (waterLevel !== null && (!Number.isFinite(waterLevel) || waterLevel < 0 || waterLevel > 100))
  ) {
    return res.status(400).json({ error: "readings-out-of-range" });
  }

  const rounded = {
    moisture: Math.round(moisture),
    temperature: Math.round(temperature),
    humidity: Math.round(humidity),
    battery: Math.round(battery),
    waterLevel: waterLevel !== null ? Math.round(waterLevel) : null,
  };

  const isSimulated = device ? Boolean(device.isSimulated) || body.source === "simulated" : body.source !== "sensor";
  const source: "sensor" | "simulated" = isSimulated ? "simulated" : "sensor";

  const reading = await addSensorReading(userId, {
    plotId,
    deviceId: device ? Number(device.id) : null,
    moisture: rounded.moisture,
    temperature: rounded.temperature,
    humidity: rounded.humidity,
    waterLevel: rounded.waterLevel,
    battery: rounded.battery,
    source,
  });
  if (!reading) return res.status(503).json({ error: "reading-could-not-be-saved" });

  if (device) {
    await markIotDeviceSeen(Number(device.id), rounded.battery, isSimulated);
    emitRealtimeEvent(userId, "device:status", {
      deviceId: device.id,
      plotId,
      status: "online",
      batteryLevel: rounded.battery,
      isSimulated,
    });
  }

  emitRealtimeEvent(userId, "sensor:reading", {
    plotId,
    plotName: plot.name,
    deviceId: device?.id ?? null,
    ...rounded,
    source,
    recordedAt: reading.recordedAt,
  });

  if (rounded.battery <= 20) {
    const note = await createNotification({
      userId,
      category: "sensor_connectivity",
      severity: "warning",
      title: `Low sensor battery (${rounded.battery}%) on ${plot.name}`,
      message: `Recharge or swap battery on ${device ? device.deviceName : plot.name} soon to prevent telemetry gaps.`,
      actionView: "IoT sensors",
    });
    emitRealtimeEvent(userId, "notification:new", { notification: note });
  }
  if (rounded.moisture < 35) {
    const note = await createNotification({
      userId,
      category: "low_moisture",
      severity: rounded.moisture < 25 ? "critical" : "warning",
      title: `Low soil moisture (${rounded.moisture}%) · ${plot.name}`,
      message: `${plot.crop} soil moisture dropped to ${rounded.moisture}%. Open Smart Irrigation to review weather hold and schedule water.`,
      actionView: "Water & irrigation",
    });
    emitRealtimeEvent(userId, "notification:new", { notification: note });
  }

  return res.status(201).json({
    ok: true,
    readingId: reading.id,
    plotId,
    deviceId: device?.id ?? null,
    source,
    recordedAt: reading.recordedAt,
  });
}
