import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { getDb } from "../../server/db";
import { iotIngestHandler } from "../../server/iot";
import { getPgSql } from "../../server/pgStore";
import { handleTrpcFetchRequest } from "../../server/_core/fetchHandler";

export const handler = async (event: {
  httpMethod: string;
  path: string;
  rawUrl?: string;
  rawQuery?: string;
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
}) => {
  const corsHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,Cookie",
    "Access-Control-Allow-Credentials": "true",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: corsHeaders, body: "" };
  }

  const normalizedPath = (event.path || "/api/trpc")
    .replace(/^\/\.netlify\/functions\/api/, "/api")
    .replace(/^\/api\/api/, "/api");

  const reqHeaders = new Headers();
  if (event.headers) {
    for (const [k, v] of Object.entries(event.headers)) {
      if (v !== undefined) reqHeaders.set(k, v);
    }
  }

  const bodyBuffer =
    event.body && event.httpMethod !== "GET" && event.httpMethod !== "HEAD"
      ? event.isBase64Encoded
        ? Buffer.from(event.body, "base64")
        : event.body
      : undefined;

  if (normalizedPath === "/api/health" && event.httpMethod === "GET") {
    const mysqlDb = await getDb();
    const pgSql = await getPgSql();
    return {
      statusCode: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        ok: true,
        service: "namma-rytha",
        mode: "netlify-functions",
        database: mysqlDb ? "mysql" : pgSql ? "postgres" : "json-fallback",
        timestamp: new Date().toISOString(),
      }),
    };
  }

  if (normalizedPath === "/api/realtime/stream" && event.httpMethod === "GET") {
    return {
      statusCode: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
      body: `retry: 30000\nevent: connected\ndata: ${JSON.stringify({ mode: "netlify-serverless", connectedAt: new Date().toISOString() })}\n\n`,
    };
  }

  if (normalizedPath === "/api/iot/ingest" && event.httpMethod === "POST") {
    let parsedBody: Record<string, unknown> = {};
    if (bodyBuffer) {
      try {
        parsedBody = JSON.parse(String(bodyBuffer)) as Record<string, unknown>;
      } catch {
        return {
          statusCode: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ error: "invalid-json" }),
        };
      }
    }
    let statusCode = 200;
    let jsonPayload: unknown = { ok: true };
    const lowerHeaders: Record<string, string> = {};
    reqHeaders.forEach((v, k) => {
      lowerHeaders[k.toLowerCase()] = v;
    });
    const reqShim = {
      body: parsedBody,
      header: (name: string) => lowerHeaders[name.toLowerCase()],
    } as unknown as ExpressRequest;
    const resShim = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(data: unknown) {
        jsonPayload = data;
        return this;
      },
    } as unknown as ExpressResponse;
    await iotIngestHandler(reqShim, resShim);
    return {
      statusCode,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(jsonPayload),
    };
  }

  const query = event.rawQuery
    ? `?${event.rawQuery}`
    : event.queryStringParameters && Object.keys(event.queryStringParameters).length > 0
      ? `?${new URLSearchParams(
          Object.entries(event.queryStringParameters).filter(([, v]) => v !== undefined) as [string, string][]
        ).toString()}`
      : "";

  const host = event.headers?.host || "rytha.netlify.app";
  const proto = event.headers?.["x-forwarded-proto"] || "https";
  const fullUrl = `${proto}://${host}${normalizedPath}${query}`;

  const webReq = new Request(fullUrl, {
    method: event.httpMethod,
    headers: reqHeaders,
    body: bodyBuffer,
  });

  const webRes = await handleTrpcFetchRequest(webReq, "/api/trpc");
  const text = await webRes.text();

  const outHeaders: Record<string, string> = { ...corsHeaders };
  const setCookies: string[] = [];
  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") {
      setCookies.push(value);
    } else {
      outHeaders[key] = value;
    }
  });

  return {
    statusCode: webRes.status,
    headers: outHeaders,
    ...(setCookies.length > 0 ? { multiValueHeaders: { "Set-Cookie": setCookies } } : {}),
    body: text,
  };
};
