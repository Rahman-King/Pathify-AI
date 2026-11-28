import { motion } from "framer-motion";
import { Clock, ShieldAlert, Zap, AlertTriangle, ArrowRight } from "lucide-react";

export interface CriticalDeadline {
  label: string;
  due: string;
  overdue?: boolean;
}

export interface AnalysisExtras {
  criticalDeadlines: CriticalDeadline[];
  risksOfInaction: string[];
  secondaryHazards: string[];
  safetyNote?: string;
}

export function CriticalCards({ data }: { data: AnalysisExtras }) {
  return (
    <div className="mt-6 grid gap-4 md:grid-cols-3">
      <Card
        accent="danger"
        title="CRITICAL DEADLINES"
        icon={<Clock className="h-4 w-4" />}
        delay={0}
      >
        <ul className="mt-3 space-y-3">
          {data.criticalDeadlines.map((d, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span>{d.label}</span>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                  d.overdue
                    ? "bg-danger/20 text-danger ring-1 ring-danger/40"
                    : "bg-warning/20 text-warning ring-1 ring-warning/40"
                }`}
              >
                {d.overdue ? "OVERDUE" : d.due}
              </span>
            </li>
          ))}
        </ul>
        {data.safetyNote && (
          <p className="mt-6 text-xs italic text-danger/80">* {data.safetyNote}</p>
        )}
      </Card>

      <Card
        accent="warning"
        title="RISK OF INACTION"
        icon={<ShieldAlert className="h-4 w-4" />}
        delay={0.08}
      >
        <ul className="mt-3 space-y-3 text-sm">
          {data.risksOfInaction.map((r, i) => (
            <li key={i} className="flex gap-2">
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        accent="trust"
        title="PREDICTED SECONDARY HAZARDS"
        icon={<Zap className="h-4 w-4" />}
        delay={0.16}
      >
        <ul className="mt-3 space-y-3 text-sm">
          {data.secondaryHazards.map((h, i) => (
            <li key={i} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-trust" />
              <span>{h}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Card({
  accent,
  title,
  icon,
  delay,
  children,
}: {
  accent: "danger" | "warning" | "trust";
  title: string;
  icon: React.ReactNode;
  delay: number;
  children: React.ReactNode;
}) {
  const ring = {
    danger: "ring-danger/30 from-danger/10",
    warning: "ring-warning/30 from-warning/10",
    trust: "ring-trust/30 from-trust/10",
  }[accent];
  const text = {
    danger: "text-danger",
    warning: "text-warning",
    trust: "text-trust",
  }[accent];
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-b to-card p-5 ring-1 ${ring} bg-card`}
    >
      <div className={`flex items-center gap-2 ${text}`}>
        {icon}
        <h4 className="text-xs font-extrabold tracking-[0.18em]">{title}</h4>
      </div>
      <div className={`mt-3 h-px w-12 ${text} opacity-40`} style={{ background: "currentColor" }} />
      {children}
    </motion.div>
  );
}

export const FALLBACK_EXTRAS: AnalysisExtras = {
  criticalDeadlines: [
    { label: "Relocate within 5 km of shore", due: "20:00", overdue: false },
    { label: "Secure roofing & outdoor objects", due: "T-12h", overdue: false },
    { label: "Confirm evacuation route", due: "Now", overdue: true },
  ],
  risksOfInaction: [
    "Trapped by storm surge along coastal corridors",
    "Severe injury from flying debris and weakened structures",
    "Blocked evacuation routes once primary highways flood",
  ],
  secondaryHazards: [
    "Extended power outages likely in low-lying zones",
    "Contaminated drinking water in flooded districts",
    "Road closures on NH-17 Northbound ramp",
  ],
  safetyNote: "Complete check-off items immediately to respect safety cutoffs.",
};
