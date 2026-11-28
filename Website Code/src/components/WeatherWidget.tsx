import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Cloud, CloudRain, Sun, Wind, Thermometer, MapPin, RefreshCcw, Loader2, Snowflake, CloudLightning, CloudFog, Moon } from "lucide-react";

interface Weather {
  tempC: number;
  windKph: number;
  code: number;
  isDay: number;
  city?: string;
}

type Cond = "clear" | "cloud" | "rain" | "snow" | "fog" | "storm";
const codeToCond = (code: number): Cond => {
  if ([0, 1].includes(code)) return "clear";
  if ([2, 3].includes(code)) return "cloud";
  if ([45, 48].includes(code)) return "fog";
  if ([95, 96, 99].includes(code)) return "storm";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if (code >= 51) return "rain";
  return "cloud";
};
const condLabel: Record<Cond, string> = {
  clear: "Clear", cloud: "Cloudy", rain: "Rainy", snow: "Snowy", fog: "Foggy", storm: "Thunderstorm",
};

const CACHE_KEY = "pathify-weather-cache";
const CACHE_TTL = 10 * 60 * 1000;

/* ============ Animated background scenes ============ */
function ClearScene({ day }: { day: boolean }) {
  if (day) {
    return (
      <>
        <motion.div
          className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br from-yellow-300 to-orange-400 blur-[2px]"
          animate={{ scale: [1, 1.06, 1], rotate: [0, 360] }}
          transition={{ scale: { duration: 3, repeat: Infinity }, rotate: { duration: 30, repeat: Infinity, ease: "linear" } }}
        />
        <motion.div
          className="absolute -right-2 -top-2 h-12 w-12 rounded-full bg-yellow-200/70"
          animate={{ scale: [1, 1.4, 1], opacity: [0.6, 0.2, 0.6] }}
          transition={{ duration: 3, repeat: Infinity }}
        />
      </>
    );
  }
  return (
    <>
      <motion.div
        className="absolute -right-4 -top-4 h-20 w-20 rounded-full bg-gradient-to-br from-slate-200 to-slate-400"
        animate={{ scale: [1, 1.03, 1] }}
        transition={{ duration: 4, repeat: Infinity }}
      />
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute h-0.5 w-0.5 rounded-full bg-white"
          style={{ top: `${10 + i * 12}%`, left: `${15 + i * 13}%` }}
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 1.5 + (i % 3), repeat: Infinity, delay: i * 0.3 }}
        />
      ))}
    </>
  );
}
function CloudScene() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-white/70 blur-sm"
          style={{
            width: 60 - i * 10,
            height: 24 - i * 4,
            top: `${10 + i * 18}%`,
            left: `${-30 - i * 10}%`,
          }}
          animate={{ x: ["0%", "300%"] }}
          transition={{ duration: 12 + i * 4, repeat: Infinity, ease: "linear", delay: i * 2 }}
        />
      ))}
    </>
  );
}
function RainScene() {
  return (
    <>
      <CloudScene />
      {[...Array(14)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute h-3 w-0.5 rounded-full bg-blue-300/80"
          style={{ left: `${(i * 7) % 100}%`, top: "-10%" }}
          animate={{ y: ["0%", "180%"], opacity: [0.9, 0.3] }}
          transition={{ duration: 0.7 + (i % 5) * 0.1, repeat: Infinity, delay: (i % 7) * 0.15, ease: "linear" }}
        />
      ))}
    </>
  );
}
function SnowScene() {
  return (
    <>
      {[...Array(16)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full bg-white"
          style={{ left: `${(i * 6) % 100}%`, top: "-10%" }}
          animate={{ y: ["0%", "200%"], x: [0, i % 2 ? 8 : -8, 0] }}
          transition={{ duration: 3 + (i % 4), repeat: Infinity, delay: (i % 8) * 0.4, ease: "linear" }}
        />
      ))}
    </>
  );
}
function StormScene() {
  return (
    <>
      <RainScene />
      <motion.div
        className="absolute inset-0 bg-yellow-200/40"
        animate={{ opacity: [0, 0, 0, 0.9, 0, 0.6, 0] }}
        transition={{ duration: 4, repeat: Infinity, times: [0, 0.4, 0.42, 0.45, 0.5, 0.55, 0.6] }}
      />
    </>
  );
}
function FogScene() {
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <motion.div
          key={i}
          className="absolute h-3 rounded-full bg-white/40 blur-md"
          style={{ width: "120%", top: `${20 + i * 18}%`, left: "-20%" }}
          animate={{ x: ["-10%", "10%"] }}
          transition={{ duration: 6 + i * 2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
        />
      ))}
    </>
  );
}

function Scene({ cond, day }: { cond: Cond; day: boolean }) {
  switch (cond) {
    case "clear": return <ClearScene day={day} />;
    case "cloud": return <CloudScene />;
    case "rain": return <RainScene />;
    case "snow": return <SnowScene />;
    case "storm": return <StormScene />;
    case "fog": return <FogScene />;
  }
}

const condIcon = (cond: Cond, day: boolean) => {
  const c = "h-6 w-6";
  switch (cond) {
    case "clear": return day ? <Sun className={c} /> : <Moon className={c} />;
    case "cloud": return <Cloud className={c} />;
    case "rain": return <CloudRain className={c} />;
    case "snow": return <Snowflake className={c} />;
    case "storm": return <CloudLightning className={c} />;
    case "fog": return <CloudFog className={c} />;
  }
};

const condGradient = (cond: Cond, day: boolean) => {
  if (cond === "clear" && day) return "from-sky-400 via-sky-300 to-amber-200";
  if (cond === "clear" && !day) return "from-indigo-900 via-slate-800 to-slate-900";
  if (cond === "cloud") return "from-slate-400 via-slate-300 to-slate-200";
  if (cond === "rain") return "from-slate-600 via-slate-500 to-slate-400";
  if (cond === "snow") return "from-slate-300 via-slate-200 to-white";
  if (cond === "storm") return "from-slate-800 via-slate-700 to-slate-500";
  if (cond === "fog") return "from-slate-400 via-slate-300 to-slate-200";
  return "from-sky-400 to-sky-200";
};

export function WeatherWidget() {
  const [w, setW] = useState<Weather | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const fetchWeather = async (force = false) => {
    setErr(null);
    if (!force) {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw);
          if (Date.now() - cached.t < CACHE_TTL) {
            setW(cached.w);
            return;
          }
        }
      } catch {}
    }
    if (!navigator.geolocation) {
      setErr("Geolocation unavailable.");
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          const lat = p.coords.latitude;
          const lng = p.coords.longitude;
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m,is_day`,
          );
          const j = await res.json();
          const cur = j.current;
          let city: string | undefined;
          try {
            const geo = await fetch(
              `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lng}&language=en&count=1`,
            );
            const gj = await geo.json();
            city = gj.results?.[0]?.name;
          } catch {}
          const data: Weather = {
            tempC: cur.temperature_2m,
            windKph: cur.wind_speed_10m,
            code: cur.weather_code,
            isDay: cur.is_day,
            city,
          };
          setW(data);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), w: data })); } catch {}
        } catch (e) {
          setErr(e instanceof Error ? e.message : "Weather lookup failed");
        } finally {
          setLoading(false);
        }
      },
      (e) => {
        setErr(e.message);
        setLoading(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
    );
  };

  useEffect(() => {
    void fetchWeather(false);
  }, []);

  const cond = useMemo<Cond>(() => (w ? codeToCond(w.code) : "cloud"), [w]);
  const day = !!w?.isDay;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br ${condGradient(cond, day)} p-4 ring-1 ring-border shadow-lg`}
    >
      {/* Animated scene */}
      <div className="pointer-events-none absolute inset-0">
        <Scene cond={cond} day={day} />
      </div>

      <div className="relative flex items-center gap-4">
        <motion.div
          className="grid h-14 w-14 place-items-center rounded-2xl bg-white/30 text-white backdrop-blur-md ring-1 ring-white/40"
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        >
          {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : condIcon(cond, day)}
        </motion.div>
        <div className="min-w-0 flex-1 text-white drop-shadow">
          {err ? (
            <div className="text-xs">Weather unavailable — {err}</div>
          ) : w ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <motion.span
                  key={Math.round(w.tempC)}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-3xl font-bold tracking-tight"
                >
                  {Math.round(w.tempC)}°
                </motion.span>
                <span className="text-sm font-medium text-white/90">{condLabel[cond]}</span>
                {w.city && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-white/85">
                    <MapPin className="h-3 w-3" /> {w.city}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-white/85">
                <span className="inline-flex items-center gap-1">
                  <Wind className="h-3 w-3" /> {Math.round(w.windKph)} km/h
                </span>
                <span className="inline-flex items-center gap-1">
                  <Thermometer className="h-3 w-3" /> {day ? "Daytime" : "Nighttime"}
                </span>
                <span>· Open-Meteo</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-white/90">Reading current conditions…</div>
          )}
        </div>
        <button
          onClick={() => fetchWeather(true)}
          className="relative grid h-9 w-9 place-items-center rounded-lg bg-white/25 text-white backdrop-blur-md hover:bg-white/40 transition"
          aria-label="Refresh weather"
          disabled={loading}
        >
          <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
    </motion.div>
  );
}
