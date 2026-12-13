import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@/lib/utils";

export interface MapPlotFeature {
  id: number;
  name: string;
  crop: string;
  growthStage?: string;
  areaAcres?: number;
  latitude?: string | null;
  longitude?: string | null;
  boundaryGeoJson?: string | null;
  moisturePct?: number | null;
  sensorSource?: string;
}

export interface MapMandiMarker {
  name: string;
  lat: number;
  lng: number;
  priceText?: string;
}

interface MapViewProps {
  className?: string;
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  zoomControlPosition?: L.ControlPosition;
  plots?: MapPlotFeature[];
  markets?: MapMandiMarker[];
  weatherBadge?: string;
  onSelectPlot?: (plotId: number) => void;
  onMapReady?: (map: unknown) => void;
}

export function MapView({
  className,
  initialCenter = { lat: 13.135, lng: 78.132 },
  initialZoom = 14,
  zoomControlPosition = "topleft",
  plots = [],
  markets = [],
  weatherBadge,
  onSelectPlot,
}: MapViewProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const layerGroup = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainer.current) return;
    if (leafletMap.current) {
      leafletMap.current.remove();
      leafletMap.current = null;
    }

    const lf = L.map(mapContainer.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false,
    });
    L.control.zoom({ position: zoomControlPosition }).addTo(lf);

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 18 },
    ).addTo(lf);

    L.tileLayer(
      "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 18, opacity: 0.72 },
    ).addTo(lf);

    layerGroup.current = L.layerGroup().addTo(lf);
    leafletMap.current = lf;
    const resizeTimer = window.setTimeout(() => lf.invalidateSize(), 150);

    return () => {
      window.clearTimeout(resizeTimer);
      lf.remove();
      leafletMap.current = null;
      layerGroup.current = null;
    };
  }, [initialCenter.lat, initialCenter.lng, initialZoom, zoomControlPosition]);

  useEffect(() => {
    const lf = leafletMap.current;
    const group = layerGroup.current;
    if (!lf || !group) return;
    group.clearLayers();

    const bounds: Array<[number, number]> = [];

    if (plots.length > 0) {
      plots.forEach((plot, index) => {
        const lat = Number(plot.latitude) || initialCenter.lat + (index === 0 ? 0.0012 : -0.0012 * index);
        const lng = Number(plot.longitude) || initialCenter.lng + (index % 2 === 0 ? -0.0018 : 0.0018);
        bounds.push([lat, lng]);

        const moisture = plot.moisturePct;
        const color = moisture == null ? "#16A34A" : moisture < 35 ? "#d97706" : moisture > 78 ? "#0284c7" : "#16A34A";

        let renderedPolygon = false;
        if (plot.boundaryGeoJson) {
          try {
            const parsed = JSON.parse(plot.boundaryGeoJson) as GeoJSON.GeoJsonObject;
            L.geoJSON(parsed, {
              style: { color, fillColor: color, fillOpacity: 0.28, weight: 2 },
            })
              .bindPopup(
                `<strong>${plot.name}</strong><br/>Crop: ${plot.crop} (${plot.areaAcres ?? 1} ac)<br/>Moisture: ${moisture ?? "No reading"}%${weatherBadge ? `<br/>${weatherBadge}` : ""}`,
              )
              .on("click", () => onSelectPlot?.(plot.id))
              .addTo(group);
            renderedPolygon = true;
          } catch {
            // fallback to radius circle if geojson invalid
          }
        }

        if (!renderedPolygon) {
          const radius = Math.max(70, Math.min(260, Math.round(90 * Math.sqrt(plot.areaAcres || 1))));
          L.circle([lat, lng], {
            radius,
            color,
            fillColor: color,
            fillOpacity: 0.28,
            weight: 2,
          })
            .bindPopup(
              `<strong>${plot.name}</strong><br/>${plot.crop} · ${plot.growthStage ?? "Active"} (${plot.areaAcres ?? 1} ac)<br/>Moisture: ${moisture !== null && moisture !== undefined ? `${moisture}% (${plot.sensorSource ?? "saved"})` : "No live sensor yet"}${weatherBadge ? `<br/>${weatherBadge}` : ""}`,
            )
            .on("click", () => onSelectPlot?.(plot.id))
            .addTo(group);
        }
      });
    } else {
      L.circleMarker([initialCenter.lat, initialCenter.lng], {
        radius: 10,
        color: "#16A34A",
        fillColor: "#DCFCE7",
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindPopup(`<strong>Farm Location</strong><br/>${weatherBadge || "Add a plot in My Farm to pin its boundary"}`)
        .addTo(group);
    }

    markets.forEach((m) => {
      bounds.push([m.lat, m.lng]);
      L.circleMarker([m.lat, m.lng], {
        radius: 8,
        color: "#795548",
        fillColor: "#fef3c7",
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(`<strong>${m.name}</strong>${m.priceText ? `<br/>${m.priceText}` : ""}`)
        .addTo(group);
    });

    if (bounds.length > 1) {
      lf.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [plots, markets, weatherBadge, initialCenter.lat, initialCenter.lng, onSelectPlot]);

  return (
    <div
      ref={mapContainer}
      className={cn("relative isolate z-0 w-full h-full min-h-[280px] overflow-hidden rounded-xl", className)}
    />
  );
}
