import { useEffect, useState } from "react";
import { MOCK_ALERTS, type AlertItem } from "./mock-data";

const KEY = "pathify-alerts-v2";
const EVENT = "pathify:alerts";

function read(): AlertItem[] {
  if (typeof window === "undefined") return MOCK_ALERTS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return MOCK_ALERTS;
    return JSON.parse(raw) as AlertItem[];
  } catch {
    return MOCK_ALERTS;
  }
}

function write(next: AlertItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
}

export const alertsStore = {
  get: read,
  set(next: AlertItem[]) {
    write(next);
  },
  add(a: AlertItem) {
    const next = [a, ...read()];
    write(next);
  },
  acknowledge(id: string, by: string) {
    const next = read().map((a) =>
      a.id === id ? { ...a, acknowledged: true, acknowledgedBy: by } : a,
    );
    write(next);
    if (typeof window !== "undefined") {
      const ack = next.find((a) => a.id === id);
      if (ack) {
        window.dispatchEvent(
          new CustomEvent("pathify:alert-acknowledged", { detail: ack }),
        );
      }
    }
  },
  clear() {
    write([]);
  },
  reset() {
    write(MOCK_ALERTS);
  },
};

export function useAlerts(): AlertItem[] {
  const [alerts, setAlerts] = useState<AlertItem[]>(() => read());
  useEffect(() => {
    const sync = () => setAlerts(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", (e) => {
      if (e.key === KEY) sync();
    });
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return alerts;
}
