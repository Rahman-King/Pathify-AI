export type ConfidenceLevel = "high" | "medium" | "low";

export interface ActionItem {
  id: string;
  title: string;
  detail: string;
  category: "Safety" | "Medical" | "Logistics" | "Identity" | "Communication";
  priority: "Critical" | "High" | "Normal";
  priorityScore: number; // 0-100
  confidence: ConfidenceLevel;
  confidenceScore: number; // 0-100
  source: string;
  humanReviewRequired?: boolean;
}

export const MOCK_DOCUMENT = {
  filename: "Coastal_Cyclone_Advisory_Bulletin_07.pdf",
  pages: 4,
  ingestedAt: "2026-06-16T17:42:00Z",
  body: [
    "BULLETIN — COASTAL DISTRICT EMERGENCY MANAGEMENT AUTHORITY",
    "Cyclone Asha is projected to make landfall within 18 hours along the southern coastline.",
    "All residents within 5 km of the shoreline are advised to relocate to designated shelters before 20:00 local time.",
    "Verify identity documents (national ID, passport) and keep digital + paper copies on your person.",
    "Households must inspect structural integrity of roofing and secure loose outdoor objects.",
    "Review your nearest evacuation route. Primary corridor: NH-17 northbound. Secondary: District Road 4 inland.",
    "Update medical records for any household member with chronic conditions and carry a 7-day medication supply.",
    "Confirm emergency contacts and a meeting point outside the affected zone in case of separation.",
    "Final logistical and medical decisions must be confirmed by certified first responders on site.",
  ],
};

export const MOCK_ACTIONS: ActionItem[] = [
  {
    id: "a1",
    title: "Sign Identity Verification",
    detail: "Confirm your national ID is current and accessible to responders.",
    category: "Identity",
    priority: "Critical",
    priorityScore: 95,
    confidence: "high",
    confidenceScore: 94,
    source:
      "Verify identity documents (national ID, passport) and keep digital + paper copies on your person.",
  },
  {
    id: "a2",
    title: "Schedule House Structural Check",
    detail: "Inspect roofing and secure loose outdoor objects before landfall window.",
    category: "Safety",
    priority: "High",
    priorityScore: 82,
    confidence: "high",
    confidenceScore: 91,
    source:
      "Households must inspect structural integrity of roofing and secure loose outdoor objects.",
  },
  {
    id: "a3",
    title: "Review Emergency Evacuation Route",
    detail: "Primary: NH-17 northbound. Backup: District Road 4 inland.",
    category: "Logistics",
    priority: "Critical",
    priorityScore: 98,
    confidence: "medium",
    confidenceScore: 76,
    source:
      "Review your nearest evacuation route. Primary corridor: NH-17 northbound. Secondary: District Road 4 inland.",
    humanReviewRequired: true,
  },
  {
    id: "a4",
    title: "Update Medical History",
    detail: "List chronic conditions; pack a 7-day medication supply.",
    category: "Medical",
    priority: "High",
    priorityScore: 78,
    confidence: "medium",
    confidenceScore: 72,
    source:
      "Update medical records for any household member with chronic conditions and carry a 7-day medication supply.",
    humanReviewRequired: true,
  },
  {
    id: "a5",
    title: "Verify Emergency Contacts",
    detail: "Confirm a meeting point outside the affected zone.",
    category: "Communication",
    priority: "Normal",
    priorityScore: 55,
    confidence: "high",
    confidenceScore: 89,
    source:
      "Confirm emergency contacts and a meeting point outside the affected zone in case of separation.",
  },
];

export interface HistoryEntry {
  id: string;
  filename: string;
  date: string;
  actions: number;
  avgConfidence: number;
  status: "Completed" | "In Review" | "Escalated";
}

export const MOCK_HISTORY: HistoryEntry[] = [
  { id: "h1", filename: "Coastal_Cyclone_Advisory_Bulletin_07.pdf", date: "2026-06-16", actions: 5, avgConfidence: 84, status: "In Review" },
  { id: "h2", filename: "Wildfire_Evac_Notice_District12.pdf", date: "2026-06-12", actions: 7, avgConfidence: 78, status: "Completed" },
  { id: "h3", filename: "Flood_Warning_RiverDelta.pdf", date: "2026-06-08", actions: 6, avgConfidence: 69, status: "Escalated" },
  { id: "h4", filename: "Heatwave_Health_Advisory.pdf", date: "2026-06-03", actions: 4, avgConfidence: 92, status: "Completed" },
  { id: "h5", filename: "Earthquake_Aftercare_Brief.pdf", date: "2026-05-28", actions: 8, avgConfidence: 81, status: "Completed" },
];

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "responder" | "admin";
  documents: number;
  avgConfidence: number;
  status: "Active" | "Idle" | "Suspended";
}

export const MOCK_USERS: AdminUser[] = [
  { id: "u1", name: "Aisha Rahman", email: "aisha@pathify.app", role: "user", documents: 12, avgConfidence: 86, status: "Active" },
  { id: "u2", name: "Marco Silva", email: "marco@pathify.app", role: "responder", documents: 34, avgConfidence: 91, status: "Active" },
  { id: "u3", name: "Priya Patel", email: "priya@pathify.app", role: "user", documents: 7, avgConfidence: 74, status: "Idle" },
  { id: "u4", name: "Jonas Weber", email: "jonas@pathify.app", role: "user", documents: 21, avgConfidence: 82, status: "Active" },
  { id: "u5", name: "Lin Chen", email: "lin@pathify.app", role: "responder", documents: 45, avgConfidence: 88, status: "Active" },
  { id: "u6", name: "Test User", email: "test@pathify.app", role: "user", documents: 2, avgConfidence: 61, status: "Suspended" },
];

export interface AlertItem {
  id: string;
  title: string;
  body: string;
  severity: "critical" | "high" | "info";
  region: string;
  time: string;
  acknowledged?: boolean;
  acknowledgedBy?: string;
}

export const MOCK_ALERTS: AlertItem[] = [
  { id: "al1", title: "Cyclone Asha — landfall imminent", body: "Projected to hit southern coastline within 18 hours. Relocate within 5 km of shore before 20:00.", severity: "critical", region: "Coastal District", time: "12 min ago" },
  { id: "al2", title: "Flash flood advisory", body: "River Delta levels exceeding threshold. Avoid low-lying roads near NH-22.", severity: "high", region: "River Delta", time: "1 h ago" },
  { id: "al3", title: "Wildfire smoke — air quality", body: "AQI 184 (Unhealthy). Vulnerable groups should remain indoors.", severity: "high", region: "District 12", time: "3 h ago" },
  { id: "al4", title: "Power maintenance window", body: "Planned outage 02:00–04:00 in sector B. Charge devices in advance.", severity: "info", region: "Sector B", time: "5 h ago" },
  { id: "al5", title: "Emergency drill scheduled", body: "Community SOS drill Friday 10:00. Pathify will simulate a bulletin.", severity: "info", region: "All regions", time: "Yesterday" },
];
