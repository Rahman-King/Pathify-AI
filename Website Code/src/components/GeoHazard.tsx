import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MapPin, AlertTriangle, Loader2, RefreshCcw, ShieldCheck } from "lucide-react";

interface Hazard {
  name: string;
  type: string;
  lat: number;
  lng: number;
  km: number;
  severity?: "info" | "warn" | "danger";
  url?: string;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const RANGE_KM = 100;
const CACHE_KEY = "pathify-hazards-cache";
const CACHE_TTL = 5 * 60 * 1000; // 5 min — dedupe

interface USGSFeature {
  properties: { mag: number; place: string; url: string; time: number };
  geometry: { coordinates: [number, number, number] };
}

interface GDACSItem {
  geometry?: { coordinates: [number, number] };
  properties?: { eventtype?: string; eventname?: string; alertlevel?: string; htmldescription?: string };
}

async function fetchHazards(pos: { lat: number; lng: number }): Promise<Hazard[]> {
  const out: Hazard[] = [];

  // USGS — earthquakes within 100km, last 24h
  try {
    const u = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${new Date(Date.now() - 24 * 3600 * 1000).toISOString()}&latitude=${pos.lat}&longitude=${pos.lng}&maxradiuskm=${RANGE_KM}&minmagnitude=2.5`;
    const r = await fetch(u);
    if (r.ok) {
      const j = await r.json();
      for (const f of (j.features || []) as USGSFeature[]) {
        const [lng, lat] = f.geometry.coordinates;
        const km = haversineKm(pos, { lat, lng });
        out.push({
          name: `M${f.properties.mag.toFixed(1)} — ${f.properties.place}`,
          type: "Earthquake",
          lat,
          lng,
          km,
          severity: f.properties.mag >= 5 ? "danger" : f.properties.mag >= 4 ? "warn" : "info",
          url: f.properties.url,
        });
      }
    }
  } catch {}

  // GDACS — global disasters (cyclones, floods, volcanoes). Free, no key.
  try {
    const r = await fetch("https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP");
    if (r.ok) {
      const j = await r.json();
      for (const f of (j.features || []) as GDACSItem[]) {
        const c = f.geometry?.coordinates;
        if (!c) continue;
        const [lng, lat] = c;
        const km = haversineKm(pos, { lat, lng });
        if (km > RANGE_KM) continue;
        const lvl = (f.properties?.alertlevel || "").toLowerCase();
        out.push({
          name: f.properties?.eventname || f.properties?.eventtype || "GDACS event",
          type: f.properties?.eventtype || "Disaster",
          lat,
          lng,
          km,
          severity: lvl === "red" ? "danger" : lvl === "orange" ? "warn" : "info",
        });
      }
    }
  } catch {}

  // NWS — alerts (US only, free, no key)
  try {
    const r = await fetch(
      `https://api.weather.gov/alerts/active?point=${pos.lat},${pos.lng}`,
      { headers: { Accept: "application/geo+json" } },
    );
    if (r.ok) {
      const j = await r.json();
      for (const f of j.features || []) {
        out.push({
          name: f.properties?.headline || f.properties?.event || "NWS alert",
          type: f.properties?.event || "Weather",
          lat: pos.lat,
          lng: pos.lng,
          km: 0,
          severity: f.properties?.severity === "Extreme" || f.properties?.severity === "Severe" ? "danger" : "warn",
        });
      }
    }
  } catch {}

  return out.filter((h) => h.km <= RANGE_KM).sort((a, b) => a.km - b.km);
}

export function GeoHazard() {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [hazards, setHazards] = useState<Hazard[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (forcePosition = false) => {
    setErr(null);
    setLoading(true);
    try {
      let here = pos;
      if (!here || forcePosition) {
        if (!navigator.geolocation) throw new Error("Geolocation not supported on this device.");
        here = await new Promise<{ lat: number; lng: number }>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
            (e) => reject(e),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
          );
        });
        setPos(here);
      }

      // Cache: dedupe rapid refreshes within TTL
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw && !forcePosition) {
          const cached = JSON.parse(raw);
          if (
            Date.now() - cached.t < CACHE_TTL &&
            Math.abs(cached.lat - here.lat) < 0.05 &&
            Math.abs(cached.lng - here.lng) < 0.05
          ) {
            setHazards(cached.hazards);
            setLoading(false);
            return;
          }
        }
      } catch {}

      const list = await fetchHazards(here);
      setHazards(list);
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ t: Date.now(), lat: here.lat, lng: here.lng, hazards: list }),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load hazards");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-warning/15 text-warning">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <h3 className="text-sm font-semibold">Nearby hazards</h3>
        <span className="ml-1 text-[10px] uppercase tracking-wider text-muted-foreground">
          ≤ {RANGE_KM} km
        </span>
        <button
          onClick={() => void load(true)}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px] hover:bg-accent disabled:opacity-50"
          aria-label="Refresh hazards"
        >
          <RefreshCcw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {loading && !hazards && (
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Scanning USGS · GDACS · NWS…
        </div>
      )}
      {err && (
        <div className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{err}</div>
      )}
      {pos && (
        <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <MapPin className="h-3 w-3" /> {pos.lat.toFixed(3)}, {pos.lng.toFixed(3)}
        </p>
      )}

      {hazards && hazards.length === 0 && !err && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 flex items-center gap-2 rounded-xl bg-success/10 p-3 text-success"
        >
          <ShieldCheck className="h-5 w-5 shrink-0" />
          <div className="text-sm font-semibold">You're good to go — no hazards within {RANGE_KM} km.</div>
        </motion.div>
      )}

      <ul className="mt-3 space-y-2">
        {(hazards || []).map((h, i) => (
          <motion.li
            key={`${h.name}-${i}`}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-start justify-between rounded-xl bg-muted/40 px-3 py-2"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {h.url ? (
                  <a href={h.url} target="_blank" rel="noreferrer" className="hover:underline">
                    {h.name}
                  </a>
                ) : (
                  h.name
                )}
              </div>
              <div className="text-[11px] text-muted-foreground">{h.type}</div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                h.severity === "danger"
                  ? "bg-danger/15 text-danger"
                  : h.severity === "warn"
                    ? "bg-warning/15 text-warning"
                    : "bg-trust/15 text-trust"
              }`}
            >
              {h.km < 1 ? "<1" : Math.round(h.km)} km
            </span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
