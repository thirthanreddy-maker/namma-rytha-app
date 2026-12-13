import { ENV } from "./_core/env";
import { getMarketPriceHistory, saveMarketPriceRows } from "./ecosystemStore";
import { KARNATAKA_MANDI_BENCHMARKS, type CropKey } from "./engines/agronomyData";

export type MarketPrice = {
  mandi: string;
  commodity: string;
  district?: string;
  state?: string;
  modalPrice: number;
  minPrice?: number;
  maxPrice?: number;
  arrivalDate?: string;
  source: "ceda-agmarknet" | "data-gov-in" | "cached" | "fallback";
};

function buildFallbackPrices(commodity: string): MarketPrice[] {
  const cropKey =
    ((Object.keys(KARNATAKA_MANDI_BENCHMARKS[0]!.pricesByCrop) as CropKey[]).find(
      (k) => k.toLowerCase() === commodity.trim().toLowerCase(),
    ) as CropKey | undefined) ?? "Tomato";

  return KARNATAKA_MANDI_BENCHMARKS.map((m) => {
    const q = m.pricesByCrop[cropKey];
    return {
      mandi: m.mandi,
      commodity: cropKey,
      district: m.mandi.split(" ")[0] ?? "Kolar",
      state: "Karnataka",
      modalPrice: q.modal,
      minPrice: q.min,
      maxPrice: q.max,
      arrivalDate: new Date().toISOString().slice(0, 10),
      source: "fallback" as const,
    };
  });
}

async function fetchDataGovInPrices(commodity: string, state?: string, district?: string): Promise<MarketPrice[]> {
  if (!ENV.dataGovInApiKey) return [];
  const url = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(ENV.dataGovInResourceId)}`);
  const params = new URLSearchParams({
    "api-key": ENV.dataGovInApiKey,
    format: "json",
    limit: "50",
    "filters[commodity]": commodity,
  });
  if (state) params.set("filters[state]", state);
  if (district) params.set("filters[district]", district);
  url.search = params.toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { headers: { accept: "application/json" }, signal: controller.signal });
    if (!response.ok) return [];
    const payload = (await response.json()) as { records?: Array<Record<string, unknown>> };
    return (payload.records ?? [])
      .map((row) => ({
        mandi: String(row.market ?? row.market_name ?? "Unknown Mandi"),
        commodity: String(row.commodity ?? commodity),
        district: row.district ? String(row.district) : undefined,
        state: row.state ? String(row.state) : undefined,
        modalPrice: Number(row.modal_price ?? 0),
        minPrice: Number(row.min_price ?? 0) || undefined,
        maxPrice: Number(row.max_price ?? 0) || undefined,
        arrivalDate: row.arrival_date ? String(row.arrival_date) : undefined,
        source: "data-gov-in" as const,
      }))
      .filter((r) => r.modalPrice > 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function getMarketPrices(commodity: string, state?: string, district?: string) {
  const fallback = buildFallbackPrices(commodity);
  const configured = Boolean((ENV.cedaApiUrl && ENV.cedaApiKey) || ENV.dataGovInApiKey);
  const nowIso = new Date().toISOString();

  if (ENV.cedaApiUrl && ENV.cedaApiKey) {
    try {
      const url = new URL(ENV.cedaApiUrl);
      url.search = new URLSearchParams({
        commodity,
        ...(state ? { state } : {}),
        ...(district ? { district } : {}),
        limit: "50",
      }).toString();
      const response = await fetch(url, {
        headers: { accept: "application/json", authorization: `Bearer ${ENV.cedaApiKey}` },
      });
      if (response.ok) {
        const payload = (await response.json()) as { data?: Array<Record<string, unknown>>; records?: Array<Record<string, unknown>> };
        const rows = payload.data ?? payload.records ?? [];
        const records: MarketPrice[] = rows
          .map((row) => ({
            mandi: String(row.market ?? row.mandi ?? row.market_name ?? "Unknown mandi"),
            commodity: String(row.commodity ?? commodity),
            district: row.district ? String(row.district) : undefined,
            state: row.state ? String(row.state) : undefined,
            modalPrice: Number(row.modal_price ?? row.modalPrice ?? row.price ?? 0),
            minPrice: Number(row.min_price ?? row.minPrice ?? 0) || undefined,
            maxPrice: Number(row.max_price ?? row.maxPrice ?? 0) || undefined,
            arrivalDate: String(row.arrival_date ?? row.date ?? "") || undefined,
            source: "ceda-agmarknet" as const,
          }))
          .filter((row) => row.modalPrice > 0);

        if (records.length > 0) {
          await saveMarketPriceRows(records.map((r) => ({ ...r, source: "ceda-agmarknet" })));
          const history = await getMarketPriceHistory(commodity);
          return {
            records,
            history,
            source: "ceda-agmarknet" as const,
            isLiveData: true,
            configured: true,
            lastUpdated: nowIso,
          };
        }
      }
    } catch (error) {
      console.warn("[Market] CEDA feed unavailable:", error);
    }
  }

  if (ENV.dataGovInApiKey) {
    try {
      const records = await fetchDataGovInPrices(commodity, state, district);
      if (records.length > 0) {
        await saveMarketPriceRows(records.map((r) => ({ ...r, source: "data-gov-in" })));
        const history = await getMarketPriceHistory(commodity);
        return {
          records,
          history,
          source: "data-gov-in" as const,
          isLiveData: true,
          configured: true,
          lastUpdated: nowIso,
        };
      }
    } catch (error) {
      console.warn("[Market] data.gov.in AGMARKNET unavailable:", error);
    }
  }

  const cachedHistory = await getMarketPriceHistory(commodity);
  if (Array.isArray(cachedHistory) && cachedHistory.length > 0) {
    const liveCached = cachedHistory.filter((h) => h.source !== "fallback");
    if (liveCached.length > 0) {
      const records: MarketPrice[] = liveCached.slice(0, 8).map((c) => ({
        mandi: String(c.mandi),
        commodity: String(c.commodity),
        district: c.district ? String(c.district) : undefined,
        state: c.state ? String(c.state) : undefined,
        modalPrice: Number(c.modalPrice),
        minPrice: c.minPrice ? Number(c.minPrice) : undefined,
        maxPrice: c.maxPrice ? Number(c.maxPrice) : undefined,
        arrivalDate: c.arrivalDate ? String(c.arrivalDate) : undefined,
        source: "cached" as const,
      }));
      return {
        records,
        history: cachedHistory,
        source: "cached" as const,
        isLiveData: false,
        configured,
        lastUpdated: String(liveCached[0]?.recordedAt ?? nowIso),
      };
    }
  }

  return {
    records: fallback,
    history: cachedHistory,
    source: "fallback" as const,
    isLiveData: false,
    configured,
    lastUpdated: nowIso,
  };
}
