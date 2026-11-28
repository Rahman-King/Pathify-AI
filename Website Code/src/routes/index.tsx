import { createFileRoute } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  LayoutDashboard,
  History as HistoryIcon,
  ShieldAlert,
  User as UserIcon,
  Users,
  LogOut,
  Sun,
  Moon,
  Upload,
  FileText,
  Sparkles,
  Send,
  AlertOctagon,
  ChevronRight,
  Eye,
  EyeOff,
  ScanLine,
  X,
  UserCheck,
  Loader2,
  CheckCircle2,
  CircleAlert,
  Zap,
  TrendingUp,
  Activity,
  Lock,
  ShieldCheck,
  Bell,
  BellRing,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  MessageCircle,
  Bot,
  Camera as CameraIcon,
  Map as MapIcon,
  Globe,
  Siren,
  ListChecks,
  Type,
  Contrast,
  Trash2,
  Plus,
  Mail,
} from "lucide-react";
import {
  MOCK_ACTIONS,
  MOCK_DOCUMENT,
  MOCK_HISTORY,
  MOCK_USERS,
  type ActionItem,
  type AlertItem,
} from "@/lib/mock-data";
import { analyzeCrisis, chatReply, ocrImage } from "@/lib/ai.functions";
import { LANGUAGES, langName, isRTL, t as tr, type LangCode } from "@/lib/i18n";
import { CriticalCards, FALLBACK_EXTRAS, type AnalysisExtras } from "@/components/CriticalCards";
import { CameraCapture } from "@/components/CameraCapture";
import { ResourceMap } from "@/components/ResourceMap";
import { SOSPage } from "@/components/SOSPage";
import { FeaturesPage } from "@/components/FeaturesPage";
import { GeoHazard } from "@/components/GeoHazard";
import { WeatherWidget } from "@/components/WeatherWidget";
import { ResponderInbox, ticketStore } from "@/components/ResponderInbox";
import { ContactPage } from "@/components/ContactPage";
import { alertsStore, useAlerts } from "@/lib/alerts-store";
import { useA11y } from "@/lib/a11y-store";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

/* ============ Language context ============ */
type LangCtx = { lang: LangCode; setLang: (c: LangCode) => void };
const LanguageContext = createContext<LangCtx>({ lang: "en", setLang: () => {} });
export const useLang = () => useContext(LanguageContext);

/* ============ Google Translate (cookie-based, reliable) ============ */
const GT_MAP: Record<string, string> = {
  en: "en", es: "es", fr: "fr", hi: "hi", ar: "ar", zh: "zh-CN", pt: "pt",
};

function setGoogTransCookie(target: string) {
  if (typeof document === "undefined") return;
  const value = target === "en" ? "" : `/en/${target}`;
  // Clear on multiple domain scopes so it actually takes effect
  const host = location.hostname;
  const parts = host.split(".");
  const rootHost = parts.length >= 2 ? "." + parts.slice(-2).join(".") : host;
  const expire = "Thu, 01 Jan 1970 00:00:00 GMT";
  // Wipe existing
  document.cookie = `googtrans=; path=/; expires=${expire}`;
  document.cookie = `googtrans=; path=/; domain=${host}; expires=${expire}`;
  document.cookie = `googtrans=; path=/; domain=${rootHost}; expires=${expire}`;
  if (value) {
    document.cookie = `googtrans=${value}; path=/`;
    document.cookie = `googtrans=${value}; path=/; domain=${host}`;
    document.cookie = `googtrans=${value}; path=/; domain=${rootHost}`;
  }
}

function setupGoogleTranslate() {
  if (typeof window === "undefined") return;
  if (document.getElementById("google-translate-script")) return;

  if (!document.getElementById("google_translate_element")) {
    const div = document.createElement("div");
    div.id = "google_translate_element";
    div.style.position = "fixed";
    div.style.top = "-9999px";
    div.style.left = "-9999px";
    div.style.visibility = "hidden";
    document.body.appendChild(div);
  }

  if (!document.getElementById("google-translate-style")) {
    const style = document.createElement("style");
    style.id = "google-translate-style";
    style.textContent = `
      .skiptranslate, .goog-te-banner-frame, .goog-te-gadget, #goog-gt-tt, .goog-tooltip, .goog-tooltip:hover { display: none !important; }
      body { top: 0 !important; position: static !important; }
      font.goog-text-highlight { background: transparent !important; box-shadow: none !important; }
      iframe.goog-te-banner-frame.skiptranslate { display: none !important; }
    `;
    document.head.appendChild(style);
  }

  (window as any).googleTranslateElementInit = function () {
    try {
      new (window as any).google.translate.TranslateElement(
        {
          pageLanguage: "en",
          includedLanguages: "en,es,fr,hi,ar,zh-CN,pt",
          autoDisplay: false,
          layout: (window as any).google.translate.TranslateElement.InlineLayout.SIMPLE,
        },
        "google_translate_element"
      );
    } catch {}
  };

  const s = document.createElement("script");
  s.id = "google-translate-script";
  s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  s.async = true;
  document.body.appendChild(s);
}

function applyGoogleTranslate(lang: LangCode) {
  if (typeof window === "undefined") return;
  const target = GT_MAP[lang] ?? "en";
  // Check current
  const current = (document.cookie.match(/googtrans=([^;]+)/)?.[1] ?? "").split("/").pop() || "en";
  if (current === target) return;
  setGoogTransCookie(target);
  // Reload so Google Translate re-bootstraps with the new cookie
  setTimeout(() => location.reload(), 50);
}


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pathify — AI Crisis-to-Action Translator" },
      {
        name: "description",
        content:
          "Pathify turns dense crisis documents into a calm, source-cited action plan with human-in-the-loop safeguards.",
      },
      { property: "og:title", content: "Pathify — AI Crisis-to-Action Translator" },
      {
        property: "og:description",
        content:
          "Calm, source-cited action plans from crisis bulletins, with AI confidence scoring and admin oversight.",
      },
    ],
  }),
  component: PathifyApp,
});

/* ===================== Types & auth ===================== */

type Role = "user" | "admin" | "responder" | "guest";
interface Session {
  username: string;
  role: Role;
  emergency?: boolean;
}
type Page = "dashboard" | "alerts" | "history" | "profile" | "admin" | "camera" | "map" | "sos" | "features" | "responder" | "contact";
type UploadStage = "idle" | "uploading" | "thinking" | "done";



/* ===================== Root ===================== */

function PathifyApp() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [session, setSession] = useState<Session | null>(null);
  const [lang, setLang] = useState<LangCode>("en");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("pathify-theme") as "light" | "dark" | null;
    if (saved) setTheme(saved);
    const savedLang = localStorage.getItem("pathify-lang") as LangCode | null;
    if (savedLang) setLang(savedLang);
  }, []);

  // Real auth: hydrate from Supabase + listen for changes
  useEffect(() => {
    let active = true;
    const hydrate = async (userId: string, fallbackName: string, fallbackEmail: string) => {
      // Fetch role + profile in parallel; default to "user" if missing
      const [{ data: roles }, { data: prof }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId),
        supabase.from("profiles").select("username, email").eq("id", userId).maybeSingle(),
      ]);
      let role: Role = "user";
      const list = (roles || []).map((r) => r.role);
      if (list.includes("admin")) role = "admin";
      else if (list.includes("responder")) role = "responder";
      if (!active) return;
      setSession({
        username: prof?.username || fallbackName || fallbackEmail.split("@")[0] || "User",
        role,
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) void hydrate(u.id, (u.user_metadata as { username?: string })?.username || "", u.email || "");
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!s?.user) {
        setSession((cur) => (cur?.emergency ? cur : null));
        return;
      }
      void hydrate(s.user.id, (s.user.user_metadata as { username?: string })?.username || "", s.user.email || "");
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    if (session?.emergency) { setSession(null); return; }
    try { await supabase.auth.signOut(); } catch {}
    setSession(null);
  };

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("pathify-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL(lang) ? "rtl" : "ltr";
    localStorage.setItem("pathify-lang", lang);
    applyGoogleTranslate(lang);
  }, [lang]);

  useEffect(() => {
    setupGoogleTranslate();
  }, []);


  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      <div className="min-h-dvh w-full bg-background text-foreground">
        <AnimatePresence mode="wait">
          {!session ? (
            <LoginScreen
              key="login"
              onLogin={setSession}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            />
          ) : (
            <Workspace
              key="ws"
              session={session}
              onLogout={handleLogout}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            />
          )}
        </AnimatePresence>
      </div>
    </LanguageContext.Provider>
  );
}

/* ===================== Login ===================== */

function LoginScreen({
  onLogin,
  theme,
  onToggleTheme,
}: {
  onLogin: (s: Session) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        if (!username.trim() || !password.trim() || !email.trim()) {
          setError("Fill in name, email and password.");
          return;
        }
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { username: username.trim() },
            emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (error) { setError(error.message); return; }
        // auto-confirm is on, so a session is created — onAuthStateChange will set the session
      } else {
        if (!email.trim() || !password.trim()) {
          setError("Enter your email and password.");
          return;
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) { setError(error.message); return; }
      }
    } finally {
      setBusy(false);
    }
  };

  const googleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: typeof window !== "undefined" ? window.location.origin : undefined,
      });
      if (result.error) { setError(result.error.message || "Google sign-in failed"); setBusy(false); return; }
      if (result.redirected) return; // browser redirects to Google
      // session set; auth listener will pick it up
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="relative grid min-h-dvh w-full lg:grid-cols-2"
    >
      <button
        onClick={onToggleTheme}
        className="absolute right-5 top-5 z-10 grid h-10 w-10 place-items-center rounded-full bg-card ring-1 ring-border hover:bg-accent"
        aria-label="Toggle theme"
      >
        {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>

      {/* Hero panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-brand-foreground font-bold">
            P
          </div>
          <span className="text-lg font-semibold tracking-[0.3em]">PATHIFY</span>
        </div>

        <div className="relative">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <h1 className="text-balance text-5xl font-bold leading-tight">
              Translate crisis documents into calm, confident action.
            </h1>
            <p className="mt-6 max-w-md text-base text-white/70">
              Source-cited AI checklists, confidence scoring, and human-in-the-loop safeguards —
              all in one workspace.
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { v: "84%", l: "Avg AI confidence" },
              { v: "5.2k", l: "Documents parsed" },
              { v: "12s", l: "Median time-to-plan" },
            ].map((s, i) => (
              <motion.div
                key={s.l}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
                className="rounded-2xl border border-white/10 bg-white/5 p-4"
              >
                <div className="text-2xl font-bold">{s.v}</div>
                <div className="mt-1 text-[11px] uppercase tracking-wider text-white/60">{s.l}</div>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="text-xs text-white/40">
          © 2026 Pathify · Human-in-the-loop safeguards active
        </div>
      </div>

      {/* Login form */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-brand-foreground font-bold">
              P
            </div>
            <span className="text-base font-semibold tracking-[0.3em]">PATHIFY</span>
          </div>
          <h2 className="mt-6 text-3xl font-bold">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signin"
              ? "Sign in with your email and password, or continue with Google."
              : "Sign up to save your action plans, alerts and emergency contacts."}
          </p>

          {mode === "signin" && (
            <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/30 p-3 text-[11px]">
              <div className="font-semibold uppercase tracking-wider text-muted-foreground">
                Trial accounts
              </div>
              <ul className="mt-1.5 space-y-1 font-mono">
                <li>👤 <button type="button" onClick={() => { setEmail("user@pathify.test"); setPassword("user123"); }} className="underline-offset-2 hover:underline">user@pathify.test / user123</button> — citizen</li>
                <li>🛡️ <button type="button" onClick={() => { setEmail("responder@pathify.test"); setPassword("responder123"); }} className="underline-offset-2 hover:underline">responder@pathify.test / responder123</button> — first responder</li>
                <li>⚙️ <button type="button" onClick={() => { setEmail("admin@pathify.test"); setPassword("admin123"); }} className="underline-offset-2 hover:underline">admin@pathify.test / admin123</button> — admin console</li>
              </ul>
            </div>
          )}

          <div className="mt-6 inline-flex rounded-xl bg-muted p-1 text-xs font-medium">
            <button
              onClick={() => setMode("signin")}
              className={`rounded-lg px-3 py-1.5 ${mode === "signin" ? "bg-card shadow" : "text-muted-foreground"}`}
            >
              Sign in
            </button>
            <button
              onClick={() => setMode("signup")}
              className={`rounded-lg px-3 py-1.5 ${mode === "signup" ? "bg-card shadow" : "text-muted-foreground"}`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div>
                <label className="text-xs font-medium text-muted-foreground">Display name</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary"
                  placeholder="Your name"
                  autoFocus
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary"
                placeholder="you@example.com"
                autoFocus={mode === "signin"}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border-2 border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{error}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>


          <button
            onClick={googleSignIn}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-card py-3 text-sm font-semibold ring-1 ring-border hover:bg-accent"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.4-.2-2.1H12v3.9h6.2c-.3 1.4-1 2.6-2.2 3.4v2.8h3.6c2.1-1.9 3.4-4.8 3.4-8z" />
              <path fill="#34A853" d="M12 23c2.9 0 5.4-.9 7.2-2.6l-3.6-2.8c-1 .6-2.2 1-3.7 1-2.8 0-5.2-1.9-6.1-4.5H2.1v2.8C3.9 20.5 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.9 14.1c-.2-.6-.4-1.3-.4-2.1s.1-1.4.4-2.1V7.1H2.1C1.4 8.6 1 10.3 1 12s.4 3.4 1.1 4.9l3.8-2.8z" />
              <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1C17.4 2.1 14.9 1 12 1 7.7 1 3.9 3.5 2.1 7.1l3.8 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
            </svg>
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            or
            <div className="h-px flex-1 bg-border" />
          </div>

          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => onLogin({ username: "Guest (Emergency)", role: "guest", emergency: true })}
            className="group relative w-full overflow-hidden rounded-xl bg-danger px-4 py-4 text-left text-white shadow-lg shadow-danger/30"
          >
            <motion.span
              className="absolute inset-0 bg-white/10"
              initial={{ x: "-100%" }}
              animate={{ x: "100%" }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
            />
            <div className="relative flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-white/20">
                <Zap className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold tracking-wide">EMERGENCY MODE</div>
                <div className="text-[11px] text-white/85">
                  Sign in immediately — no credentials required
                </div>
              </div>
              <ChevronRight className="h-5 w-5" />
            </div>
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  );
}

/* ===================== Workspace shell ===================== */

function Workspace({
  session,
  onLogout,
  theme,
  onToggleTheme,
}: {
  session: Session;
  onLogout: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const [page, setPage] = useState<Page>(session.emergency ? "dashboard" : "dashboard");

  const alerts = useAlerts();
  const alertBadge = alerts.filter((a) => a.severity !== "info" && !a.acknowledged).length;
  const tickets = typeof window !== "undefined" ? ticketStore.list() : [];
  const responderBadge = tickets.filter((t) => t.status !== "resolved").length;
  const nav: { id: Page; label: string; icon: React.ReactNode; adminOnly?: boolean; responderOnly?: boolean; badge?: number }[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "alerts", label: "Alerts", icon: <Bell className="h-4 w-4" />, badge: alertBadge },
    { id: "sos", label: "SOS", icon: <Siren className="h-4 w-4" /> },
    { id: "map", label: "Resource Map", icon: <MapIcon className="h-4 w-4" /> },
    { id: "camera", label: "Camera", icon: <CameraIcon className="h-4 w-4" /> },
    { id: "history", label: "History", icon: <HistoryIcon className="h-4 w-4" /> },
    { id: "features", label: "Features", icon: <ListChecks className="h-4 w-4" /> },
    { id: "profile", label: "Profile", icon: <UserIcon className="h-4 w-4" /> },
    { id: "contact", label: "Contact", icon: <Mail className="h-4 w-4" /> },
    { id: "responder", label: "Responder Inbox", icon: <ShieldCheck className="h-4 w-4" />, responderOnly: true, badge: responderBadge },
    { id: "admin", label: "Admin Console", icon: <Users className="h-4 w-4" />, adminOnly: true },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex min-h-dvh w-full"
    >
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-card/60 px-4 py-6 md:flex">
        <div className="flex items-center gap-2 px-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-brand-foreground font-bold">
            P
          </div>
          <span className="text-sm font-semibold tracking-[0.3em]">PATHIFY</span>
        </div>

        <nav className="mt-8 flex-1 space-y-1">
          {nav
            .filter((n) => (!n.adminOnly || session.role === "admin") && (!n.responderOnly || session.role === "responder" || session.role === "admin"))
            .map((n) => {
              const active = page === n.id;
              return (
                <button
                  key={n.id}
                  onClick={() => setPage(n.id)}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground/80 hover:bg-muted"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="navpill"
                      className="absolute inset-0 -z-10 rounded-xl bg-primary"
                      transition={{ type: "spring", damping: 22, stiffness: 220 }}
                    />
                  )}
                  {n.icon}
                  <span className="flex-1 text-left">{n.label}</span>
                  {n.badge ? (
                    <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold ${active ? "bg-white/20 text-white" : "bg-danger text-white"}`}>
                      {n.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
        </nav>

        {session.emergency && (
          <div className="mb-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-danger">
              <ShieldAlert className="h-3.5 w-3.5" /> Emergency session
            </div>
            <p className="mt-1 text-muted-foreground">
              Limited features. Identity not verified.
            </p>
          </div>
        )}

        <div className="rounded-xl bg-muted/60 p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-primary text-sm font-semibold">
              {session.username[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{session.username}</div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {session.role}
              </div>
            </div>
            <button
              onClick={onLogout}
              className="grid h-8 w-8 place-items-center rounded-lg hover:bg-card"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/80 px-5 py-3 backdrop-blur md:px-8">
          {/* mobile pages dropdown */}
          <div className="flex md:hidden items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-brand-foreground font-bold text-xs">
              P
            </div>
            <select
              value={page}
              onChange={(e) => setPage(e.target.value as Page)}
              className="rounded-lg border border-border bg-card px-2 py-1.5 text-sm"
            >
              {nav
                .filter((n) => (!n.adminOnly || session.role === "admin") && (!n.responderOnly || session.role === "responder" || session.role === "admin"))
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
            </select>
          </div>
          <h1 className="hidden text-lg font-semibold capitalize md:block">{page === "admin" ? "Admin Console" : page}</h1>
          <div className="ml-auto flex items-center gap-2">
            <A11yControls />
            <LanguageSwitcher />
            <button
              onClick={onToggleTheme}
              className="grid h-9 w-9 place-items-center rounded-lg bg-card ring-1 ring-border hover:bg-accent"
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              onClick={onLogout}
              className="hidden md:inline-flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-xs font-medium ring-1 ring-border hover:bg-accent"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-5 py-6 md:px-8 md:py-8">
          <AnimatePresence mode="wait">
            {page === "dashboard" && <Dashboard key="d" session={session} />}
            {page === "alerts" && <AlertsPage key="al" session={session} />}
            {page === "sos" && <SOSPage key="sos" />}
            {page === "map" && <ResourceMap key="map" />}
            {page === "camera" && <CameraCapture key="cam" />}
            {page === "history" && <HistoryPage key="h" />}
            {page === "features" && <FeaturesPage key="feat" />}
            {page === "profile" && <ProfilePage key="p" session={session} />}
            {page === "contact" && <ContactPage key="contact" />}
            {page === "admin" && session.role === "admin" && <AdminPage key="a" />}
            {page === "responder" && (session.role === "responder" || session.role === "admin") && <ResponderInbox key="resp" responder={session.username} />}
          </AnimatePresence>
        </main>
      </div>

      <AIAssistant />
    </motion.div>
  );
}

/* ===================== Language Switcher ===================== */

function LanguageSwitcher() {
  const { lang, setLang } = useLang();
  return (
    <div className="relative">
      <Globe className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as LangCode)}
        className="appearance-none rounded-lg bg-card py-2 pl-7 pr-7 text-xs font-medium ring-1 ring-border hover:bg-accent focus:outline-none"
        aria-label="Language"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ===================== A11y Controls ===================== */

function A11yControls() {
  const { size, setSize, highContrast, setHighContrast } = useA11y();
  const cycleSize = () => {
    const order: ("sm" | "md" | "lg" | "xl")[] = ["sm", "md", "lg", "xl"];
    setSize(order[(order.indexOf(size) + 1) % order.length]);
  };
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={cycleSize}
        title={`Font size: ${size}`}
        aria-label={`Cycle font size (current ${size})`}
        className="grid h-9 w-9 place-items-center rounded-lg bg-card ring-1 ring-border hover:bg-accent"
      >
        <Type className="h-4 w-4" />
      </button>
      <button
        onClick={() => setHighContrast(!highContrast)}
        title="High contrast"
        aria-label="Toggle high contrast"
        aria-pressed={highContrast}
        className={`grid h-9 w-9 place-items-center rounded-lg ring-1 transition ${
          highContrast ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-accent"
        }`}
      >
        <Contrast className="h-4 w-4" />
      </button>
    </div>
  );
}



/* ===================== DASHBOARD ===================== */

function scheduleDeadlineReminders(
  deadlines: { label: string; due: string; overdue?: boolean }[],
) {
  if (typeof window === "undefined" || typeof Notification === "undefined") return;
  const fire = (label: string, due: string) => {
    if (Notification.permission === "granted") {
      new Notification("Pathify deadline reminder", { body: `${label} — due ${due}` });
    }
  };
  const trigger = () => {
    deadlines.slice(0, 3).forEach((d, i) => {
      setTimeout(() => fire(d.label, d.due), 8000 + i * 4000);
    });
  };
  if (Notification.permission === "default") {
    Notification.requestPermission().then((p) => {
      if (p === "granted") trigger();
    });
  } else if (Notification.permission === "granted") {
    trigger();
  }
}


function Dashboard({ session }: { session: Session }) {
  const { lang } = useLang();
  const [stage, setStage] = useState<UploadStage>("idle");
  const [safetyOpen, setSafetyOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<{
    items: ActionItem[];
    extras: AnalysisExtras;
    source: "ai" | "fallback";
  }>({ items: MOCK_ACTIONS, extras: FALLBACK_EXTRAS, source: "fallback" });
  const [aiError, setAiError] = useState<string | null>(null);

  const fire = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 1800);
  };

  const runAnalysis = useCallback(
    async (text: string) => {
      setAiError(null);
      setStage("uploading");
      // Brief ingest animation for UX
      await new Promise((r) => setTimeout(r, 700));
      setStage("thinking");
      try {
        const result = await analyzeCrisis({
          data: { text, language: langName(lang) },
        });
        const items: ActionItem[] = (result.actions || []).map(
          (a: Record<string, unknown>, i: number) => ({
            id: (a.id as string) || `ai-${i}`,
            title: (a.title as string) || "Action",
            detail: (a.detail as string) || "",
            category: (a.category as ActionItem["category"]) || "Safety",
            priority: (a.priority as ActionItem["priority"]) || "Normal",
            priorityScore: Math.max(0, Math.min(100, Number(a.priorityScore) || 50)),
            confidence:
              (Number(a.confidenceScore) || 70) >= 85
                ? "high"
                : (Number(a.confidenceScore) || 70) >= 65
                  ? "medium"
                  : "low",
            confidenceScore: Math.max(0, Math.min(100, Number(a.confidenceScore) || 70)),
            source: (a.source as string) || "",
            humanReviewRequired: Boolean(a.humanReviewRequired),
          }),
        );
        setAnalysis({
          items: items.length ? items : MOCK_ACTIONS,
          extras: {
            criticalDeadlines: result.criticalDeadlines || FALLBACK_EXTRAS.criticalDeadlines,
            risksOfInaction: result.risksOfInaction || FALLBACK_EXTRAS.risksOfInaction,
            secondaryHazards: result.secondaryHazards || FALLBACK_EXTRAS.secondaryHazards,
            safetyNote: FALLBACK_EXTRAS.safetyNote,
          },
          source: "ai",
        });
        setStage("done");
        scheduleDeadlineReminders(result.criticalDeadlines || []);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "AI request failed");
        // Fall back to mock so the demo always works
        setAnalysis({ items: MOCK_ACTIONS, extras: FALLBACK_EXTRAS, source: "fallback" });
        setStage("done");
      }
    },
    [lang],
  );

  const runSample = () => void runAnalysis(MOCK_DOCUMENT.body.join("\n"));

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Reset input so re-uploading the same file works
    e.target.value = "";
    let text = "";
    const isText = file.type.startsWith("text/") || /\.(txt|md|csv|json)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    if (isText) {
      text = await file.text();
    } else if (isImage || isPdf) {
      setStage("uploading");
      fire(isPdf ? "Reading PDF…" : "Running OCR on image…");
      try {
        const dataUrl: string = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result as string);
          r.onerror = reject;
          r.readAsDataURL(file);
        });
        const result = await ocrImage({ data: { imageDataUrl: dataUrl, filename: file.name } });
        text = result.text || `Uploaded ${isPdf ? "PDF" : "image"}: ${file.name}`;
        if (text.length < 30) throw new Error("Empty extraction");
        fire("Extraction complete — analyzing");
      } catch (err) {
        console.warn("OCR failed:", err);
        text = `Uploaded ${isPdf ? "PDF" : "image"}: ${file.name}\n\n${MOCK_DOCUMENT.body.join("\n")}`;
        fire("Extraction fell back to sample");
      }
    } else {
      // Last resort: try as text
      try {
        text = await file.text();
        if (!text.trim()) throw new Error("empty");
      } catch {
        text = `Uploaded document: ${file.name}\n\n${MOCK_DOCUMENT.body.join("\n")}`;
      }
    }
    void runAnalysis(text);
  };

  const submitEntry = () => {
    if (!entry.trim()) return;
    void runAnalysis(entry.trim());
    setEntry("");
  };

  const openAssistant = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pathify:openAssistant", { detail: { voice: true } }));
    }
  };

  const avgConfidence = Math.round(
    analysis.items.reduce((s, a) => s + a.confidenceScore, 0) / Math.max(1, analysis.items.length),
  );
  const avgPriority = Math.round(
    analysis.items.reduce((s, a) => s + a.priorityScore, 0) / Math.max(1, analysis.items.length),
  );

  return (
    <PageWrap>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">
            {session.emergency ? "Emergency dashboard" : `Hi, ${session.username}`}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Drop a crisis document. Pathify uses Gemini to translate it into a calm, source-cited action plan.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Stat label="Avg AI confidence" value={`${avgConfidence}%`} icon={<Sparkles className="h-4 w-4" />} tone="primary" />
          <Stat label="Avg priority score" value={`${avgPriority}`} icon={<TrendingUp className="h-4 w-4" />} tone="warning" />
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-1 text-[11px] font-semibold text-warning">
              <CircleAlert className="h-3 w-3" /> ACTION REQUIRED
            </span>
            <h3 className="ml-1 text-base font-semibold">Document-to-Action</h3>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-trust/10 px-2 py-0.5 text-[10px] font-semibold text-trust">
              <Sparkles className="h-3 w-3" /> Powered by Gemini
            </span>
          </div>

          <AnimatePresence mode="wait">
            {stage === "idle" && (
              <motion.div
                key="idle"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-5"
              >
                <button
                  onClick={() => fileRef.current?.click()}
                  className="group grid w-full place-items-center rounded-2xl border-2 border-dashed border-border py-14 transition hover:border-primary hover:bg-primary/5"
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf,text/plain"
                    className="hidden"
                    onChange={handleFile}
                  />
                  <Upload className="h-8 w-8 text-primary transition group-hover:scale-110" />
                  <span className="mt-3 text-sm font-semibold text-primary">
                    {tr(lang, "upload_cta")}
                  </span>
                  <span className="mt-1 text-xs text-muted-foreground">PDF · JPG · PNG · TXT</span>
                </button>
                <button
                  onClick={runSample}
                  className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-semibold text-brand-foreground"
                >
                  {tr(lang, "use_sample")}: {MOCK_DOCUMENT.filename}
                </button>
                {/* Live weather under upload — hidden once analysis is shown */}
                <WeatherWidget />
              </motion.div>
            )}
            {stage === "uploading" && <UploadSkeleton key="u" />}
            {stage === "thinking" && <ThinkingAnimation key="t" />}
            {stage === "done" && (
              <ResultDashboard
                key="r"
                items={analysis.items}
                extras={analysis.extras}
                aiPowered={analysis.source === "ai"}
                aiError={aiError}
                onReset={() => setStage("idle")}
                onHumanReview={() => setSafetyOpen(true)}
              />
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-6">
          {/* Big voice button */}
          <button
            onClick={openAssistant}
            className="group relative flex w-full items-center justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-trust px-5 py-4 text-left text-white shadow-lg shadow-primary/30 transition hover:scale-[1.01]"
          >
            <div className="flex items-center gap-3">
              <span className="relative grid h-12 w-12 place-items-center rounded-full bg-white/15">
                <Mic className="h-6 w-6" />
                <motion.span
                  className="absolute inset-0 rounded-full bg-white/30"
                  animate={{ scale: [1, 1.4], opacity: [0.5, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity }}
                />
              </span>
              <div>
                <div className="text-base font-semibold">{tr(lang, "voice_cta")}</div>
                <div className="text-xs text-white/80">Voice + text · Gemini powered</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger">
              <span className="text-base">✱</span> Quick crisis entry
            </div>
            <div className="mt-3 flex items-center gap-2">
              <textarea
                value={entry}
                onChange={(e) => setEntry(e.target.value)}
                placeholder="Describe an unfolding situation…"
                rows={3}
                className="flex-1 resize-none rounded-xl bg-muted px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
              />
              <button
                onClick={submitEntry}
                disabled={!entry.trim() || stage === "uploading" || stage === "thinking"}
                className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
                aria-label={tr(lang, "analyze_with_ai")}
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">{tr(lang, "analyze_with_ai")} →</p>
          </div>

          <button
            onClick={() => setSafetyOpen(true)}
            className="group relative flex w-full items-center justify-between overflow-hidden rounded-2xl bg-danger px-5 py-4 text-left text-white shadow-lg shadow-danger/30"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15">
                <AlertOctagon className="h-5 w-5" />
              </span>
              <div>
                <div className="text-base font-semibold">Request human review</div>
                <div className="text-xs text-white/80">Escalate to a certified responder</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5" />
          </button>

          <GeoHazard />
          <IntelligenceEngine />
        </div>
      </div>

      {/* Critical analysis cards */}
      {stage === "done" && (
        <CriticalCards data={analysis.extras} />
      )}

      <Toast message={toast} />

      <AnimatePresence>
        {safetyOpen && <SafetyGateway onClose={() => setSafetyOpen(false)} session={session} />}
      </AnimatePresence>
    </PageWrap>
  );
}

function Stat({
  label,
  value,
  icon,
  tone = "primary",
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone?: "primary" | "warning" | "success" | "danger";
}) {
  const toneCls = {
    primary: "bg-primary/10 text-primary",
    warning: "bg-warning/15 text-warning",
    success: "bg-success/15 text-success",
    danger: "bg-danger/15 text-danger",
  }[tone];
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-border">
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${toneCls}`}>{icon}</span>
      <div>
        <div className="text-lg font-bold leading-tight">{value}</div>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function PageWrap({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="mx-auto w-full max-w-7xl"
    >
      {children}
    </motion.div>
  );
}

function Toast({ message }: { message: string | null }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-lg"
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ===================== Upload/Thinking/Result ===================== */

function UploadSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="mt-5 rounded-2xl bg-muted/40 p-5 ring-1 ring-border"
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-brand" /> Ingesting document…
      </div>
      <div className="mt-4 space-y-2">
        {[100, 85, 70, 92, 60, 78].map((w, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0.3 }}
            animate={{ opacity: [0.3, 0.9, 0.3] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.1 }}
            className="h-3 rounded-md bg-muted"
            style={{ width: `${w}%` }}
          />
        ))}
      </div>
    </motion.div>
  );
}

function ThinkingAnimation() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="mt-5 flex flex-col items-center rounded-2xl bg-muted/40 p-10 ring-1 ring-border"
    >
      <div className="relative grid h-32 w-32 place-items-center">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-0 rounded-full border-2 border-brand/40"
            animate={reduce ? {} : { scale: [0.7, 1.1, 0.7], opacity: [0.2, 0.8, 0.2] }}
            transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.4 }}
          />
        ))}
        <motion.div
          animate={reduce ? {} : { rotate: 360 }}
          transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
          className="grid h-16 w-16 place-items-center rounded-2xl bg-brand text-brand-foreground"
        >
          <Sparkles className="h-7 w-7" />
        </motion.div>
      </div>
      <div className="mt-6 text-center">
        <p className="text-base font-semibold">AI is translating crisis to action…</p>
        <p className="mt-1 text-xs text-muted-foreground">
          <ThinkingLines />
        </p>
      </div>
    </motion.div>
  );
}

function ThinkingLines() {
  const lines = useMemo(
    () => [
      "Parsing 4 pages of bulletin text…",
      "Extracting entities, times & locations…",
      "Cross-referencing safety guidelines…",
      "Scoring priority & confidence…",
      "Attaching source citations…",
    ],
    [],
  );
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % lines.length), 700);
    return () => clearInterval(t);
  }, [lines.length]);
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={i}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
      >
        {lines[i]}
      </motion.span>
    </AnimatePresence>
  );
}

function ResultDashboard({
  items: rawItems,
  extras: _extras,
  aiPowered,
  aiError,
  onReset,
  onHumanReview,
}: {
  items: ActionItem[];
  extras: AnalysisExtras;
  aiPowered: boolean;
  aiError: string | null;
  onReset: () => void;
  onHumanReview: () => void;
}) {
  const [items, setItems] = useState(() =>
    rawItems
      .map((a) => ({ ...a, _done: false }))
      .sort((a, b) => b.priorityScore - a.priorityScore),
  );
  useEffect(() => {
    setItems(
      rawItems
        .map((a) => ({ ...a, _done: false }))
        .sort((a, b) => b.priorityScore - a.priorityScore),
    );
  }, [rawItems]);
  const [sourceMode, setSourceMode] = useState(false);
  const [activeSource, setActiveSource] = useState<ActionItem | null>(null);

  const toggle = (id: string) =>
    setItems((arr) => arr.map((it) => (it.id === id ? { ...it, _done: !it._done } : it)));

  const done = items.filter((i) => i._done).length;
  const avgConf = Math.round(items.reduce((s, a) => s + a.confidenceScore, 0) / Math.max(1, items.length));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="mt-5"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat label="Tasks" value={`${done}/${items.length}`} icon={<CheckCircle2 className="h-4 w-4" />} />
        <MiniStat label="Avg confidence" value={`${avgConf}%`} icon={<Sparkles className="h-4 w-4" />} />
        <MiniStat
          label="Human review"
          value={`${items.filter((i) => i.humanReviewRequired).length}`}
          icon={<UserCheck className="h-4 w-4" />}
        />
      </div>

      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full bg-success"
          initial={{ width: 0 }}
          animate={{ width: `${(done / items.length) * 100}%` }}
          transition={{ type: "spring", damping: 18 }}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Action Plan <span className="text-muted-foreground font-normal">· {done}/{items.length} complete</span>
        </h3>
        <div className="flex items-center gap-2">
          {aiPowered ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
              <Sparkles className="h-3 w-3" /> Gemini
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning" title={aiError ?? ""}>
              <CircleAlert className="h-3 w-3" /> Offline sample
            </span>
          )}
          <button
            onClick={() => setSourceMode((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
              sourceMode
                ? "bg-primary text-primary-foreground ring-primary"
                : "bg-card text-foreground ring-border"
            }`}
          >
            {sourceMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Source View
          </button>
        </div>
      </div>

      <motion.ul
        className="mt-3 space-y-2"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
      >
        {items.map((it) => (
          <ChecklistItem
            key={it.id}
            item={it}
            done={it._done}
            onToggle={() => toggle(it.id)}
            onSource={() => setActiveSource(it)}
            onHumanReview={onHumanReview}
            sourceMode={sourceMode}
          />
        ))}
      </motion.ul>

      <div className="mt-5 rounded-xl bg-muted/60 p-3 text-center text-[11px] text-muted-foreground">
        Pathify provides AI-generated guidance based on document extraction. Verify critical
        information with relevant authorities.
      </div>

      <button
        onClick={onReset}
        className="mt-4 w-full rounded-xl bg-card py-3 text-sm font-medium ring-1 ring-border hover:bg-accent"
      >
        Translate another document
      </button>

      <AnimatePresence>
        {activeSource && (
          <SourceModal item={activeSource} onClose={() => setActiveSource(null)} />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function MiniStat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2 ring-1 ring-border">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <div>
        <div className="text-sm font-bold leading-tight">{value}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function ChecklistItem({
  item,
  done,
  onToggle,
  onSource,
  onHumanReview,
  sourceMode,
}: {
  item: ActionItem & { _done?: boolean };
  done: boolean;
  onToggle: () => void;
  onSource: () => void;
  onHumanReview: () => void;
  sourceMode: boolean;
}) {
  return (
    <motion.li
      variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
      className={`rounded-2xl bg-card p-4 ring-1 transition ${
        done ? "ring-success/40" : "ring-border"
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          onClick={onToggle}
          className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition ${
            done ? "border-success bg-success text-white" : "border-border bg-card"
          }`}
        >
          <AnimatePresence>
            {done && (
              <motion.svg
                key="check"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                viewBox="0 0 24 24"
                className="h-4 w-4"
              >
                <motion.path
                  d="M5 12l4 4 10-10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.svg>
            )}
          </AnimatePresence>
        </button>

        <div className="min-w-0 flex-1">
          <div className="relative inline-block">
            <p
              className={`text-sm font-semibold transition-colors ${
                done ? "text-muted-foreground" : "text-foreground"
              }`}
            >
              {item.title}
            </p>
            <motion.span
              initial={false}
              animate={{ scaleX: done ? 1 : 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              style={{ originX: 0 }}
              className="absolute left-0 top-1/2 h-0.5 w-full bg-muted-foreground/70"
            />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>

          {/* Score bars */}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <ScoreBar label="Priority" value={item.priorityScore} tone="warning" />
            <ScoreBar label="AI confidence" value={item.confidenceScore} tone="primary" />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <PriorityBadge p={item.priority} />
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
              {item.category}
            </span>
            {item.humanReviewRequired && (
              <button
                onClick={onHumanReview}
                className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-medium text-warning hover:bg-warning/25"
              >
                <UserCheck className="h-3 w-3" /> Human review
              </button>
            )}
            <button
              onClick={onSource}
              className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/20"
            >
              <ScanLine className="h-3 w-3" /> Source
            </button>
          </div>

          <AnimatePresence>
            {sourceMode && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 overflow-hidden"
              >
                <div className="rounded-lg bg-warning/10 p-2 text-[11px] leading-snug">
                  <span className="font-semibold text-warning">From source: </span>
                  <mark className="bg-warning/40 text-foreground">{item.source}</mark>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.li>
  );
}

function ScoreBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "primary" | "warning";
}) {
  const color = tone === "primary" ? "bg-primary" : "bg-warning";
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>{label}</span>
        <span className="text-foreground">{value}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <motion.div
          className={`h-full ${color}`}
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

function PriorityBadge({ p }: { p: ActionItem["priority"] }) {
  const cls =
    p === "Critical"
      ? "bg-danger/15 text-danger"
      : p === "High"
        ? "bg-brand/15 text-brand"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{p}</span>
  );
}

function SourceModal({ item, onClose }: { item: ActionItem; onClose: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ type: "spring", damping: 22 }}
        className="w-full max-w-lg rounded-3xl bg-card p-6 shadow-2xl"
      >
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <span className="text-xs font-medium text-muted-foreground">
            {MOCK_DOCUMENT.filename}
          </span>
          <button onClick={onClose} className="ml-auto p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h4 className="mt-2 text-lg font-semibold">{item.title}</h4>
        <div className="mt-3 max-h-72 overflow-y-auto rounded-xl bg-muted/60 p-3 text-sm leading-relaxed">
          {MOCK_DOCUMENT.body.map((line, i) => (
            <p
              key={i}
              className={
                line === item.source
                  ? "rounded bg-warning/40 px-1 py-0.5 font-medium text-foreground"
                  : "text-muted-foreground"
              }
            >
              {line}
            </p>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Highlighted text is the exact snippet Pathify used to justify this recommendation.
        </p>
      </motion.div>
    </motion.div>
  );
}

function IntelligenceEngine() {
  return (
    <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-brand" />
        <h3 className="text-sm font-semibold">Intelligence Engine</h3>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">Ambient context processing layers</p>
      <div className="mt-3 space-y-2">
        {["Document parser", "Geo-context", "Voice intent", "Risk ranking"].map((n, i) => (
          <motion.div
            key={n}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 * i }}
            className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs"
          >
            <span>{n}</span>
            <span className="flex items-center gap-1 text-success">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" /> live
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function SafetyGateway({ onClose, session }: { onClose: () => void; session?: Session }) {
  const [note, setNote] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const escalate = () => {
    const username = session?.username || "Anonymous user";
    const message =
      note.trim() ||
      "User requested human review of their AI-generated action plan. Please confirm next steps.";

    const sendEscalation = (location?: { lat: number; lng: number }) => {
      const ticket = ticketStore.create({ user: username, message, location });

      // Push a high-severity alert (admin sees + responders see)
      alertsStore.add({
        id: `esc-${ticket.id}`,
        title: `Escalation from ${username}`,
        body: message.slice(0, 140),
        severity: "high",
        region: location ? `${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}` : "Unknown",
        time: "just now",
      });

      // Stub admin email — logged so dev/QA can verify; replace with backend send when DB is wired.
      console.info(
        "[Pathify] Admin email (stub) → admin@pathify.app",
        { subject: `Escalation: ${username}`, body: message, ticketId: ticket.id, location },
      );

      setDone("Responder notified. They'll reply in the Responder Inbox.");
      setTimeout(onClose, 1800);
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => sendEscalation({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => sendEscalation(),
        { timeout: 4000 },
      );
    } else {
      sendEscalation();
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: "spring", damping: 22 }}
        className="w-full max-w-md rounded-3xl bg-card p-6 text-center shadow-2xl"
      >
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-warning/15 text-warning">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h3 className="mt-4 text-lg font-bold">Human-in-the-Loop Safeguard</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Pathify is an assistant, not a final decision-maker. A certified human responder will pick this up.
        </p>

        {!done && (
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Anything the responder should know? (optional)"
            className="mt-4 w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-left text-sm outline-none focus:border-primary"
          />
        )}
        {done && (
          <div className="mt-4 rounded-xl bg-success/10 px-3 py-2 text-sm text-success">
            ✓ {done}
          </div>
        )}

        {!done && (
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              onClick={onClose}
              className="flex-1 rounded-xl bg-muted py-2.5 text-sm font-medium hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={escalate}
              className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Escalate to responder
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/* ===================== HISTORY ===================== */

function HistoryPage() {
  const [q, setQ] = useState("");
  const filtered = MOCK_HISTORY.filter((h) =>
    h.filename.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <PageWrap>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Document history</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Every crisis bulletin you've translated, with its AI confidence trail.
          </p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search history…"
          className="w-full max-w-xs rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
        />
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl bg-card ring-1 ring-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Document</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Actions</th>
              <th className="px-5 py-3">Avg confidence</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((h, i) => (
              <motion.tr
                key={h.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="border-t border-border hover:bg-muted/30"
              >
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-medium">{h.filename}</span>
                  </div>
                </td>
                <td className="px-5 py-3 text-muted-foreground">{h.date}</td>
                <td className="px-5 py-3">{h.actions}</td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full ${
                          h.avgConfidence >= 85
                            ? "bg-success"
                            : h.avgConfidence >= 70
                              ? "bg-warning"
                              : "bg-danger"
                        }`}
                        style={{ width: `${h.avgConfidence}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold">{h.avgConfidence}%</span>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <StatusPill status={h.status} />
                </td>
              </motion.tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  No documents match "{q}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </PageWrap>
  );
}

function StatusPill({ status }: { status: string }) {
  const cls =
    status === "Completed"
      ? "bg-success/15 text-success"
      : status === "Escalated"
        ? "bg-danger/15 text-danger"
        : "bg-warning/15 text-warning";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>
      {status}
    </span>
  );
}

/* ===================== PROFILE ===================== */

function ProfilePage({ session }: { session: Session }) {
  const [name, setName] = useState(session.username === "admin" ? "Pat Admin" : session.username === "user" ? "Sam User" : "Guest");
  const [email, setEmail] = useState(`${session.username.toLowerCase()}@pathify.app`);
  const [phone, setPhone] = useState("+1 555 0143");
  const [contact, setContact] = useState("Alex Doe — +1 555 0190");
  const [saved, setSaved] = useState(false);

  const save = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  return (
    <PageWrap>
      <h2 className="text-2xl font-bold">Profile</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage your identity, contacts, and emergency settings.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <div className="flex flex-col items-center text-center">
            <div className="grid h-24 w-24 place-items-center rounded-full bg-primary/15 text-3xl font-bold text-primary">
              {name[0]}
            </div>
            <h3 className="mt-4 text-lg font-semibold">{name}</h3>
            <p className="text-xs text-muted-foreground">{email}</p>
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
              <ShieldCheck className="h-3 w-3" /> {session.role}
            </span>
            {session.emergency && (
              <span className="mt-2 inline-flex rounded-full bg-danger/15 px-2.5 py-1 text-[10px] font-semibold text-danger">
                Emergency session
              </span>
            )}
          </div>

          <div className="mt-6 space-y-2 text-xs">
            <Row label="Documents parsed" value="12" />
            <Row label="Avg confidence" value="86%" />
            <Row label="Member since" value="Jan 2026" />
          </div>
        </div>

        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <h3 className="text-base font-semibold">Personal details</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" value={name} onChange={setName} />
            <Field label="Email" value={email} onChange={setEmail} />
            <Field label="Phone" value={phone} onChange={setPhone} />
            <Field label="Emergency contact" value={contact} onChange={setContact} />
          </div>

          <h3 className="mt-8 text-base font-semibold">Security</h3>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-muted/40 p-3">
            <div className="flex items-center gap-2 text-sm">
              <Lock className="h-4 w-4 text-muted-foreground" /> Two-factor authentication
            </div>
            <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
              Enabled
            </span>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              onClick={save}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Save changes
            </button>
            <AnimatePresence>
              {saved && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-success"
                >
                  ✓ Saved
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </PageWrap>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border-2 border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
      />
    </label>
  );
}

/* ===================== ADMIN ===================== */

function AdminPage() {
  const totalUsers = MOCK_USERS.length;
  const totalDocs = MOCK_USERS.reduce((s, u) => s + u.documents, 0);
  const avgConfidence = Math.round(
    MOCK_USERS.reduce((s, u) => s + u.avgConfidence, 0) / MOCK_USERS.length,
  );
  const escalations = MOCK_HISTORY.filter((h) => h.status === "Escalated").length;

  return (
    <PageWrap>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Admin console</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Aggregate app stats, user oversight, and AI quality monitoring.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" /> Admin
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <BigStat label="Average AI confidence" value={`${avgConfidence}%`} icon={<Sparkles className="h-5 w-5" />} tone="primary" />
        <BigStat label="Active users" value={`${totalUsers}`} icon={<Users className="h-5 w-5" />} tone="success" />
        <BigStat label="Documents processed" value={`${totalDocs}`} icon={<FileText className="h-5 w-5" />} tone="warning" />
        <BigStat label="Human escalations" value={`${escalations}`} icon={<AlertOctagon className="h-5 w-5" />} tone="danger" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">AI confidence by user</h3>
          </div>
          <div className="mt-4 space-y-3">
            {MOCK_USERS.map((u, i) => (
              <motion.div
                key={u.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{u.name}</span>
                  <span className="text-muted-foreground">{u.avgConfidence}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className={`h-full ${
                      u.avgConfidence >= 85
                        ? "bg-success"
                        : u.avgConfidence >= 70
                          ? "bg-warning"
                          : "bg-danger"
                    }`}
                    initial={{ width: 0 }}
                    animate={{ width: `${u.avgConfidence}%` }}
                    transition={{ duration: 0.7, delay: i * 0.05 }}
                  />
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
          <div className="flex items-center gap-2 border-b border-border px-5 py-3">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Users</h3>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-5 py-2.5">User</th>
                <th className="px-5 py-2.5">Role</th>
                <th className="px-5 py-2.5">Docs</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {MOCK_USERS.map((u) => (
                <tr key={u.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="grid h-7 w-7 place-items-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
                        {u.name[0]}
                      </div>
                      <div>
                        <div className="font-medium">{u.name}</div>
                        <div className="text-[11px] text-muted-foreground">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wider">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3">{u.documents}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        u.status === "Active"
                          ? "bg-success/15 text-success"
                          : u.status === "Idle"
                            ? "bg-warning/15 text-warning"
                            : "bg-danger/15 text-danger"
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrap>
  );
}

function BigStat({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone: "primary" | "warning" | "success" | "danger";
}) {
  const toneCls = {
    primary: "bg-primary/10 text-primary",
    warning: "bg-warning/15 text-warning",
    success: "bg-success/15 text-success",
    danger: "bg-danger/15 text-danger",
  }[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl bg-card p-5 ring-1 ring-border"
    >
      <div className="flex items-center justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${toneCls}`}>{icon}</span>
      </div>
      <div className="mt-4 text-3xl font-bold">{value}</div>
      <div className="mt-1 text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
    </motion.div>
  );
}

/* ===================== ALERTS ===================== */

function AlertsPage({ session }: { session: Session }) {
  const alerts = useAlerts();
  const [filter, setFilter] = useState<"all" | "critical" | "high" | "info">("all");
  const [popup, setPopup] = useState<AlertItem | null>(null);
  const isAdmin = session.role === "admin";

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<AlertItem>).detail;
      if (!isAdmin) {
        setPopup(detail);
        // Browser notification if permitted
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Alert acknowledged by admin", { body: detail.title });
        }
        setTimeout(() => setPopup(null), 6000);
      }
    };
    window.addEventListener("pathify:alert-acknowledged", handler as EventListener);
    return () => window.removeEventListener("pathify:alert-acknowledged", handler as EventListener);
  }, [isAdmin]);

  const visible = alerts.filter((a) => filter === "all" || a.severity === filter);
  const counts = {
    all: alerts.length,
    critical: alerts.filter((a) => a.severity === "critical").length,
    high: alerts.filter((a) => a.severity === "high").length,
    info: alerts.filter((a) => a.severity === "info").length,
  };

  const ack = (id: string) => alertsStore.acknowledge(id, session.username);

  const addTestAlert = () => {
    alertsStore.add({
      id: `al-${Date.now()}`,
      title: "New incoming bulletin",
      body: "Admin-created test alert for live broadcast verification.",
      severity: "high",
      region: "Test",
      time: "just now",
    });
  };

  return (
    <PageWrap>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Live alerts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time bulletins from connected authorities and Pathify's intelligence engine.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["all", "critical", "high", "info"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize ring-1 transition ${
                filter === k
                  ? "bg-primary text-primary-foreground ring-primary"
                  : "bg-card text-foreground ring-border hover:bg-accent"
              }`}
            >
              {k} · {counts[k]}
            </button>
          ))}
          <button
            onClick={() => alertsStore.clear()}
            className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1.5 text-xs font-medium ring-1 ring-border hover:bg-accent"
            title="Clear all alerts on this device"
          >
            <Trash2 className="h-3 w-3" /> Clear all
          </button>
          {isAdmin && (
            <button
              onClick={addTestAlert}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              <Plus className="h-3 w-3" /> Broadcast test
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="mt-4 rounded-xl bg-muted/40 px-4 py-2 text-xs text-muted-foreground ring-1 ring-border">
          You're viewing alerts in read-only mode. Only administrators can acknowledge bulletins.
        </div>
      )}

      <motion.ul
        className="mt-6 space-y-3"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
      >
        {visible.map((a) => (
          <AlertCard key={a.id} alert={a} canAck={isAdmin} onAck={() => ack(a.id)} />
        ))}
        {visible.length === 0 && (
          <li className="rounded-2xl bg-card p-8 text-center text-sm text-muted-foreground ring-1 ring-border">
            No alerts in this category.{" "}
            <button onClick={() => alertsStore.reset()} className="text-primary underline">
              Restore sample feed
            </button>
          </li>
        )}
      </motion.ul>

      <AnimatePresence>
        {popup && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed left-1/2 top-6 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl bg-card p-4 shadow-2xl ring-1 ring-primary"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Admin acknowledged
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold">{popup.title}</div>
                <div className="text-[11px] text-muted-foreground">
                  by {popup.acknowledgedBy ?? "admin"}
                </div>
              </div>
              <button onClick={() => setPopup(null)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageWrap>
  );
}

function AlertCard({ alert, canAck, onAck }: { alert: AlertItem; canAck: boolean; onAck: () => void }) {
  const tone =
    alert.severity === "critical"
      ? { bar: "bg-danger", chip: "bg-danger/15 text-danger", icon: <BellRing className="h-4 w-4" /> }
      : alert.severity === "high"
        ? { bar: "bg-warning", chip: "bg-warning/15 text-warning", icon: <AlertOctagon className="h-4 w-4" /> }
        : { bar: "bg-primary", chip: "bg-primary/15 text-primary", icon: <Bell className="h-4 w-4" /> };

  return (
    <motion.li
      variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
      className={`relative overflow-hidden rounded-2xl bg-card p-5 ring-1 transition ${
        alert.acknowledged ? "opacity-70 ring-border" : "ring-border"
      }`}
    >
      <span className={`absolute left-0 top-0 h-full w-1 ${tone.bar}`} />
      <div className="flex items-start gap-3 pl-2">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone.chip}`}>
          {tone.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{alert.title}</h3>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${tone.chip}`}>
              {alert.severity}
            </span>
            <span className="text-[11px] text-muted-foreground">{alert.region} · {alert.time}</span>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">{alert.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canAck ? (
              <button
                onClick={onAck}
                disabled={alert.acknowledged}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition ${
                  alert.acknowledged
                    ? "bg-success/15 text-success ring-success/30"
                    : "bg-primary text-primary-foreground ring-primary hover:opacity-90"
                }`}
              >
                {alert.acknowledged ? `✓ Acknowledged by ${alert.acknowledgedBy ?? "admin"}` : "Acknowledge"}
              </button>
            ) : alert.acknowledged ? (
              <span className="rounded-lg bg-success/15 px-3 py-1.5 text-xs font-semibold text-success ring-1 ring-success/30">
                ✓ Acknowledged by {alert.acknowledgedBy ?? "admin"}
              </span>
            ) : (
              <span className="rounded-lg bg-muted px-3 py-1.5 text-xs text-muted-foreground ring-1 ring-border">
                Awaiting admin response
              </span>
            )}
            <button className="rounded-lg bg-card px-3 py-1.5 text-xs font-medium ring-1 ring-border hover:bg-accent">
              View details
            </button>
          </div>
        </div>
      </div>
    </motion.li>
  );
}

/* ===================== AI VOICE ASSISTANT ===================== */

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
}

function generateAssistantReply(input: string): string {
  const q = input.toLowerCase();
  if (/sos|emergency|help/.test(q))
    return "I've flagged this as an emergency. Tap the red SOS button on the dashboard to dispatch — a certified responder will take over within 2 minutes.";
  if (/evacuat|route|escape/.test(q))
    return "Primary evacuation corridor is NH-17 northbound. Backup route: District Road 4 inland. Keep ID and 7-day medication supply with you.";
  if (/cyclone|storm|wind|asha/.test(q))
    return "Cyclone Asha is projected to make landfall in ~18 hours. Move at least 5 km from the shoreline before 20:00 local time.";
  if (/medic|medicat|doctor/.test(q))
    return "Pack a 7-day medication supply, update your medical history in your Profile, and note any chronic conditions for responders.";
  if (/confidence|score|how sure/.test(q))
    return "Each action shows a priority score and an AI confidence score. Anything below 75% confidence is flagged for human review.";
  if (/alert|warning|bulletin/.test(q))
    return "You have 3 active non-info alerts. The most critical is Cyclone Asha — open the Alerts page to acknowledge.";
  if (/admin|stats|user/.test(q))
    return "Admin Console shows average AI confidence, active users, total documents, and escalations. Only admins can access it.";
  if (/hello|hi|hey/.test(q))
    return "Hi! I'm Pathify's assistant. Ask me about alerts, your action plan, evacuation routes, or how to escalate to a human.";
  return "I'm a calm-mode assistant. I can summarise alerts, explain your action plan, or escalate to a human responder — what do you need?";
}

function AIAssistant() {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { id: "m0", role: "assistant", text: "Hi — I'm Pathify's Gemini-powered assistant. Tap the mic or type to ask about your alerts or action plan." },
  ]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const [thinking, setThinking] = useState(false);
  const recogRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  // Open assistant from outside (Dashboard voice button)
  useEffect(() => {
    const handler = (e: Event) => {
      setOpen(true);
      const detail = (e as CustomEvent<{ voice?: boolean }>).detail;
      if (detail?.voice) setTimeout(() => startListening(), 350);
    };
    window.addEventListener("pathify:openAssistant", handler);
    return () => window.removeEventListener("pathify:openAssistant", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const speak = (text: string) => {
    if (!speakEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voiceLang =
        { en: "en-US", es: "es-ES", fr: "fr-FR", hi: "hi-IN", ar: "ar-SA", zh: "zh-CN", pt: "pt-BR" }[lang] ?? "en-US";
      u.lang = voiceLang;
      u.rate = 1;
      u.pitch = 1;
      window.speechSynthesis.speak(u);
    } catch {}
  };

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const userMsg: ChatMsg = { id: `u${Date.now()}`, role: "user", text: clean };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setThinking(true);
    try {
      const history = nextMessages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.text }));
      const { reply } = await chatReply({ data: { messages: history, language: langName(lang) } });
      const aiMsg: ChatMsg = { id: `a${Date.now()}`, role: "assistant", text: reply };
      setMessages((m) => [...m, aiMsg]);
      speak(reply);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "I couldn't reach the AI just now. Please try again.";
      setMessages((m) => [...m, { id: `e${Date.now()}`, role: "assistant", text: `⚠ ${msg}` }]);
    } finally {
      setThinking(false);
    }
  };

  const startListening = () => {
    if (typeof window === "undefined") return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert("Voice input isn't supported in this browser. Try Chrome or Edge.");
      return;
    }
    const r = new SR();
    const voiceLang =
      { en: "en-US", es: "es-ES", fr: "fr-FR", hi: "hi-IN", ar: "ar-SA", zh: "zh-CN", pt: "pt-BR" }[lang] ?? "en-US";
    r.lang = voiceLang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript as string;
      setListening(false);
      void send(transcript);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  const stopListening = () => {
    try {
      recogRef.current?.stop();
    } catch {}
    setListening(false);
  };

  return (
    <>
      {/* Floating launcher */}
      <AnimatePresence>
        {!open && (
          <motion.button
            key="launch"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            onClick={() => setOpen(true)}
            className="fixed bottom-6 right-6 z-40 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/30 hover:scale-105 transition"
            aria-label="Open AI assistant"
          >
            <MessageCircle className="h-6 w-6" />
            <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-brand text-[10px] font-bold text-brand-foreground">
              AI
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            transition={{ type: "spring", damping: 22 }}
            className="fixed bottom-6 right-6 z-40 flex h-[560px] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl bg-card shadow-2xl ring-1 ring-border"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <div className="relative grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-primary">
                <Bot className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold">Pathify Assistant</div>
                <div className="text-[11px] text-muted-foreground">
                  Voice & text · {listening ? "listening…" : thinking ? "thinking…" : "online"}
                </div>
              </div>
              <button
                onClick={() => setSpeakEnabled((v) => !v)}
                className="grid h-8 w-8 place-items-center rounded-lg hover:bg-muted"
                aria-label="Toggle voice replies"
                title={speakEnabled ? "Voice replies on" : "Voice replies off"}
              >
                {speakEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
              </button>
              <button
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg hover:bg-muted"
                aria-label="Close assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                      m.role === "user"
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-muted text-foreground rounded-bl-sm"
                    }`}
                  >
                    {m.text}
                  </div>
                </motion.div>
              ))}
              {thinking && (
                <div className="flex justify-start">
                  <div className="flex gap-1 rounded-2xl rounded-bl-sm bg-muted px-3.5 py-3">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="h-1.5 w-1.5 rounded-full bg-foreground/50"
                        animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quick suggestions */}
            {messages.length <= 2 && (
              <div className="flex flex-wrap gap-1.5 px-4 pb-2">
                {["What are my top alerts?", "Show evacuation route", "How sure are you?"].map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="rounded-full bg-muted px-2.5 py-1 text-[11px] hover:bg-accent"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex items-center gap-2 border-t border-border bg-card p-3"
            >
              <button
                type="button"
                onClick={listening ? stopListening : startListening}
                className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition ${
                  listening
                    ? "bg-danger text-white"
                    : "bg-muted text-foreground hover:bg-accent"
                }`}
                aria-label={listening ? "Stop listening" : "Start voice input"}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening && (
                  <motion.span
                    className="absolute inset-0 rounded-full bg-danger"
                    animate={{ scale: [1, 1.4], opacity: [0.5, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                  />
                )}
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={listening ? "Listening…" : "Ask the assistant…"}
                className="flex-1 rounded-full bg-muted px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
