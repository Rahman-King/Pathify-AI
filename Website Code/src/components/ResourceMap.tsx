import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import { MapPin, Heart, Home, Droplet, Fuel, Phone, Filter, Crosshair, Loader2 } from "lucide-react";

type ResType = "shelter" | "hospital" | "water" | "fuel" | "hotline";

interface Resource {
  id: string;
  name: string;
  type: ResType;
  address: string;
  status: "Open" | "Full" | "Closed";
  lat: number;
  lng: number;
}

// Static seed dataset — extended at runtime with live OSM Overpass results.
const SEED: Resource[] = [
  { id: "r1", name: "Valley High School Shelter", type: "shelter", address: "1200 Academic Way", status: "Open", lat: 12.9716, lng: 77.5946 },
  { id: "r2", name: "Coastal District Hospital", type: "hospital", address: "550 Harbor Rd", status: "Open", lat: 12.9352, lng: 77.6245 },
  { id: "r3", name: "Community Center Shelter", type: "shelter", address: "78 Civic Plaza", status: "Full", lat: 12.9606, lng: 77.5775 },
  { id: "r4", name: "Mobile Clinic — NH-17", type: "hospital", address: "Mile 18, NH-17", status: "Open", lat: 12.9881, lng: 77.6098 },
  { id: "r5", name: "Water Distribution Point", type: "water", address: "Block 12, Sector B", status: "Open", lat: 12.9767, lng: 77.5713 },
  { id: "r6", name: "Fuel Reserve Depot", type: "fuel", address: "Industrial Rd 4", status: "Open", lat: 12.9456, lng: 77.5510 },
  { id: "r7", name: "Emergency Hotline", type: "hotline", address: "Dial 112", status: "Open", lat: 12.9569, lng: 77.6089 },
];

const TYPE_META: Record<ResType, { label: string; icon: React.ReactNode; color: string; emoji: string }> = {
  shelter: { label: "Shelters", icon: <Home className="h-3.5 w-3.5" />, color: "bg-primary text-primary-foreground", emoji: "🏠" },
  hospital: { label: "Hospitals", icon: <Heart className="h-3.5 w-3.5" />, color: "bg-danger text-white", emoji: "🏥" },
  water: { label: "Water", icon: <Droplet className="h-3.5 w-3.5" />, color: "bg-trust text-white", emoji: "💧" },
  fuel: { label: "Fuel", icon: <Fuel className="h-3.5 w-3.5" />, color: "bg-warning text-foreground", emoji: "⛽" },
  hotline: { label: "Hotline", icon: <Phone className="h-3.5 w-3.5" />, color: "bg-success text-white", emoji: "📞" },
};

function pinIcon(type: ResType) {
  const m = TYPE_META[type];
  return L.divIcon({
    className: "pathify-pin",
    html: `<div style="display:grid;place-items:center;width:34px;height:34px;border-radius:999px;background:white;box-shadow:0 4px 14px rgba(0,0,0,.25);border:2px solid currentColor;font-size:18px">${m.emoji}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function Recenter({ pos }: { pos: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (pos) map.flyTo([pos.lat, pos.lng], 13, { duration: 0.8 });
  }, [pos, map]);
  return null;
}

const OFFLINE_KEY = "pathify-resources-offline";

export function ResourceMap() {
  const [active, setActive] = useState<ResType | "all">("all");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [extra, setExtra] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Resource | null>(null);

  // Hydrate offline cache
  useEffect(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_KEY);
      if (raw) setExtra(JSON.parse(raw));
    } catch {}
  }, []);

  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPos(here);
        void loadOSM(here);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 },
    );
  };

  const loadOSM = async (here: { lat: number; lng: number }) => {
    setLoading(true);
    try {
      // Overpass API — free, OSM. Single combined query, cached client-side.
      const radius = 5000;
      const q = `[out:json][timeout:15];(
        node["amenity"="hospital"](around:${radius},${here.lat},${here.lng});
        node["emergency"="shelter"](around:${radius},${here.lat},${here.lng});
        node["amenity"="shelter"](around:${radius},${here.lat},${here.lng});
        node["amenity"="fuel"](around:${radius},${here.lat},${here.lng});
        node["amenity"="drinking_water"](around:${radius},${here.lat},${here.lng});
      );out;`;
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: q,
      });
      if (!res.ok) throw new Error(`OSM ${res.status}`);
      const j = await res.json();
      const items: Resource[] = (j.elements || []).slice(0, 60).map((e: { id: number; lat: number; lon: number; tags?: Record<string, string> }) => {
        const t = e.tags || {};
        let type: ResType = "shelter";
        if (t.amenity === "hospital") type = "hospital";
        else if (t.amenity === "fuel") type = "fuel";
        else if (t.amenity === "drinking_water") type = "water";
        else if (t.amenity === "shelter" || t.emergency === "shelter") type = "shelter";
        return {
          id: `osm-${e.id}`,
          name: t.name || `${TYPE_META[type].label.slice(0, -1)}`,
          type,
          address: t["addr:street"] || t["addr:full"] || "OpenStreetMap",
          status: "Open",
          lat: e.lat,
          lng: e.lon,
        };
      });
      setExtra(items);
      try {
        localStorage.setItem(OFFLINE_KEY, JSON.stringify(items));
      } catch {}
    } catch {
      // Keep cached/seed data — offline-friendly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo(() => [...SEED, ...extra], [extra]);
  const visible = useMemo(
    () => all.filter((r) => active === "all" || r.type === active),
    [all, active],
  );

  const center: [number, number] = pos ? [pos.lat, pos.lng] : [12.9716, 77.5946];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Resource map</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Live OpenStreetMap with shelters, hospitals, water & fuel near you.
            {loading && (
              <span className="ml-2 inline-flex items-center gap-1 text-trust">
                <Loader2 className="h-3 w-3 animate-spin" /> updating from OSM
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={locate}
            className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1.5 text-xs font-medium ring-1 ring-border hover:bg-accent"
          >
            <Crosshair className="h-3 w-3" /> My location
          </button>
          <div className="flex items-center gap-1.5 rounded-full bg-card p-1 ring-1 ring-border">
            <button
              onClick={() => setActive("all")}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                active === "all" ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Filter className="h-3 w-3" /> All
            </button>
            {(Object.keys(TYPE_META) as ResType[]).map((t) => (
              <button
                key={t}
                onClick={() => setActive(t)}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                  active === t ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {TYPE_META[t].icon} {TYPE_META[t].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl ring-1 ring-border">
          <MapContainer
            center={center}
            zoom={13}
            style={{ height: "100%", width: "100%" }}
            scrollWheelZoom
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Recenter pos={pos} />
            {pos && (
              <>
                <Circle
                  center={[pos.lat, pos.lng]}
                  radius={5000}
                  pathOptions={{ color: "#2563eb", fillOpacity: 0.05 }}
                />
                <Marker position={[pos.lat, pos.lng]} icon={L.divIcon({
                  className: "",
                  html: `<div style="width:18px;height:18px;border-radius:999px;background:#2563eb;border:3px solid white;box-shadow:0 0 0 4px rgba(37,99,235,.25)"></div>`,
                  iconSize: [18, 18],
                  iconAnchor: [9, 9],
                })}>
                  <Popup>You are here</Popup>
                </Marker>
              </>
            )}
            {visible.map((r) => (
              <Marker
                key={r.id}
                position={[r.lat, r.lng]}
                icon={pinIcon(r.type)}
                eventHandlers={{ click: () => setSelected(r) }}
              >
                <Popup>
                  <div className="text-sm font-semibold">{r.name}</div>
                  <div className="text-xs text-muted-foreground">{r.address}</div>
                  <div className="mt-1 text-[11px]">{TYPE_META[r.type].label} · {r.status}</div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
          {visible.map((r) => {
            const meta = TYPE_META[r.type];
            const isSel = selected?.id === r.id;
            return (
              <button
                key={r.id}
                onClick={() => setSelected(r)}
                className={`flex w-full items-center gap-3 rounded-xl bg-card p-3 text-left ring-1 transition ${
                  isSel ? "ring-primary" : "ring-border hover:bg-accent"
                }`}
              >
                <span className={`grid h-9 w-9 place-items-center rounded-lg ${meta.color}`}>
                  {meta.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{r.name}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        r.status === "Open" ? "bg-success/15 text-success" : r.status === "Full" ? "bg-warning/15 text-warning" : "bg-danger/15 text-danger"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    <MapPin className="-mt-0.5 mr-1 inline h-3 w-3" />
                    {r.address}
                  </p>
                </div>
              </button>
            );
          })}
          {visible.length === 0 && (
            <div className="rounded-xl bg-card p-4 text-xs text-muted-foreground ring-1 ring-border">
              No resources of this type nearby.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
