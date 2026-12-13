import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";
import type { Server } from "node:http";
import type { Duplex } from "node:stream";
import { sdk } from "./_core/sdk";

export type RealtimeEventType =
  | "connected"
  | "sensor:reading"
  | "notification:new"
  | "irrigation:event"
  | "community:post"
  | "announcement:published"
  | "device:status";

export type RealtimeEvent = {
  type: RealtimeEventType;
  payload: Record<string, unknown>;
  timestamp: string;
};

type WsClient = {
  id: string;
  userId: number;
  socket: Duplex;
};

type SseClient = {
  id: string;
  userId: number;
  res: Response;
};

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const wsClients = new Set<WsClient>();
const sseClients = new Set<SseClient>();
let clientSeq = 0;

function encodeWsFrame(text: string, opcode = 0x1): Buffer {
  const payload = Buffer.from(text, "utf8");
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendWsMessage(socket: Duplex, event: RealtimeEvent) {
  if (socket.destroyed || !socket.writable) return false;
  try {
    socket.write(encodeWsFrame(JSON.stringify(event)));
    return true;
  } catch {
    return false;
  }
}

export function emitRealtimeEvent(
  userId: number | "all",
  type: RealtimeEventType,
  payload: Record<string, unknown> = {},
) {
  const event: RealtimeEvent = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };

  for (const client of Array.from(wsClients)) {
    if (userId !== "all" && client.userId !== userId) continue;
    const ok = sendWsMessage(client.socket, event);
    if (!ok) wsClients.delete(client);
  }

  const sseData = `event: message\ndata: ${JSON.stringify(event)}\n\n`;
  for (const client of Array.from(sseClients)) {
    if (userId !== "all" && client.userId !== userId) continue;
    try {
      client.res.write(sseData);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function getRealtimeStats() {
  return {
    wsClients: wsClients.size,
    sseClients: sseClients.size,
    totalConnected: wsClients.size + sseClients.size,
  };
}

export function attachWebSocketServer(server: Server) {
  server.on("upgrade", async (req, socket, head) => {
    const pathname = (req.url || "").split("?")[0];
    if (pathname !== "/ws") {
      return;
    }

    const key = req.headers["sec-websocket-key"];
    if (typeof key !== "string" || !key) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    let userId: number;
    try {
      const user = await sdk.authenticateRequest(req as Request);
      userId = user.id;
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const accept = createHash("sha1").update(`${key}${WS_MAGIC}`).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        "",
      ].join("\r\n"),
    );

    if (head && head.length > 0) {
      // ignore any leftover bytes cleanly
    }

    const client: WsClient = {
      id: `ws_${++clientSeq}`,
      userId,
      socket,
    };
    wsClients.add(client);

    sendWsMessage(socket, {
      type: "connected",
      payload: { userId, transport: "websocket" },
      timestamp: new Date().toISOString(),
    });

    const pingInterval = setInterval(() => {
      if (socket.destroyed || !socket.writable) {
        clearInterval(pingInterval);
        wsClients.delete(client);
        return;
      }
      try {
        socket.write(encodeWsFrame("", 0x9));
      } catch {
        clearInterval(pingInterval);
        wsClients.delete(client);
      }
    }, 25_000);
    pingInterval.unref?.();

    socket.on("data", (buf) => {
      if (buf.length < 2) return;
      const opcode = buf[0] & 0x0f;
      if (opcode === 0x8) {
        try {
          socket.write(encodeWsFrame("", 0x8));
        } catch {
          // ignore
        }
        socket.end();
      } else if (opcode === 0x9) {
        try {
          socket.write(encodeWsFrame("", 0xa));
        } catch {
          // ignore
        }
      }
    });

    const cleanup = () => {
      clearInterval(pingInterval);
      wsClients.delete(client);
    };
    socket.on("close", cleanup);
    socket.on("error", cleanup);
  });
}

export function registerRealtimeRoutes(app: Express) {
  app.get("/api/realtime/stream", async (req, res) => {
    let userId: number;
    try {
      const user = await sdk.authenticateRequest(req);
      userId = user.id;
    } catch {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const client: SseClient = {
      id: `sse_${++clientSeq}`,
      userId,
      res,
    };
    sseClients.add(client);

    const welcome: RealtimeEvent = {
      type: "connected",
      payload: { userId, transport: "sse" },
      timestamp: new Date().toISOString(),
    };
    res.write(`event: message\ndata: ${JSON.stringify(welcome)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(`: keep-alive ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(client);
      }
    }, 25_000);
    keepAlive.unref?.();

    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
  });
}
