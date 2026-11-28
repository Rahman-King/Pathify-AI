import { motion } from "framer-motion";
import {
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Bell,
  Mic,
  Camera,
  Map,
  Globe,
  Siren,
  Users,
  ScanLine,
  Eye,
} from "lucide-react";

const GROUPS = [
  {
    title: "AI Core",
    icon: <Sparkles className="h-5 w-5" />,
    items: [
      "Gemini-powered Document-to-Action analysis with structured JSON output",
      "AI confidence + priority scoring for every action item",
      "Critical deadlines, risks of inaction & secondary hazard predictions",
      "Source-citation 'Transparency View' toggle on every checklist item",
      "OCR for image uploads via Gemini Vision",
    ],
  },
  {
    title: "Safety & Trust",
    icon: <ShieldCheck className="h-5 w-5" />,
    items: [
      "Human-in-the-Loop modal for medical/legal/evacuation decisions",
      "Emergency Mode one-tap sign-in",
      "Dedicated SOS page with customizable personal emergency number",
      "Geolocation-based nearby hazard scan",
    ],
  },
  {
    title: "Alerts & Live Data",
    icon: <Bell className="h-5 w-5" />,
    items: [
      "Real-time alerts feed synced across roles",
      "Admin-only acknowledgement (broadcasts notification to clients)",
      "Severity filters & clear-all controls",
      "Deadline reminders via browser notifications",
    ],
  },
  {
    title: "Communication",
    icon: <Mic className="h-5 w-5" />,
    items: [
      "Floating AI assistant with voice (Web Speech) + text",
      "Gemini-powered chat with conversation history",
      "Text-to-Speech in 7 languages incl. RTL Arabic",
    ],
  },
  {
    title: "Field Tools",
    icon: <Camera className="h-5 w-5" />,
    items: [
      "Live field camera with snapshot + download",
      "Interactive resource map (shelters / hospitals / supplies)",
      "Route-to-resource quick action",
    ],
  },
  {
    title: "Identity & Roles",
    icon: <Users className="h-5 w-5" />,
    items: [
      "Sign-in, Sign-up, Emergency Mode, and fake Google OAuth button",
      "User / Admin / Guest role separation",
      "Admin Console with average AI confidence stats",
      "Profile page with editable details & 2FA indicator",
    ],
  },
  {
    title: "Accessibility",
    icon: <Eye className="h-5 w-5" />,
    items: [
      "Font size & high-contrast toggles",
      "Dark + light themes",
      "7-language switcher with RTL support",
      "Keyboard-navigable controls & ARIA labels",
    ],
  },
];

export function FeaturesPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-5xl"
    >
      <h2 className="text-2xl font-bold">Everything Pathify can do</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A complete list of features shipped so far.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.title} className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                {g.icon}
              </span>
              <h3 className="text-sm font-semibold">{g.title}</h3>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {g.items.map((it) => (
                <li key={it} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
