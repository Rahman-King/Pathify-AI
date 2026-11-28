import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Inbox, Send, CheckCircle2, Clock, ShieldCheck, User, MapPin } from "lucide-react";

export interface ResponderTicket {
  id: string;
  user: string;
  message: string;
  location?: { lat: number; lng: number };
  createdAt: number;
  status: "open" | "in_progress" | "resolved";
  replies: { from: "user" | "responder"; text: string; at: number }[];
}

const KEY = "pathify-responder-tickets";
const EVT = "pathify:tickets";

function read(): ResponderTicket[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

function write(next: ResponderTicket[]) {
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(EVT, { detail: next }));
}

export const ticketStore = {
  list: read,
  create(t: Omit<ResponderTicket, "id" | "createdAt" | "status" | "replies">) {
    const ticket: ResponderTicket = {
      ...t,
      id: `t-${Date.now()}`,
      createdAt: Date.now(),
      status: "open",
      replies: [],
    };
    const all = read();
    write([ticket, ...all]);
    return ticket;
  },
  reply(id: string, from: "user" | "responder", text: string) {
    const all = read();
    const next = all.map((t) =>
      t.id === id
        ? {
            ...t,
            status: from === "responder" ? "in_progress" : t.status,
            replies: [...t.replies, { from, text, at: Date.now() }],
          }
        : t,
    );
    write(next);
  },
  resolve(id: string) {
    const all = read();
    write(all.map((t) => (t.id === id ? { ...t, status: "resolved" } : t)));
  },
};

function useTickets() {
  const [list, setList] = useState<ResponderTicket[]>(() => read());
  useEffect(() => {
    const sync = () => setList(read());
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", (e) => e.key === KEY && sync());
    return () => window.removeEventListener(EVT, sync);
  }, []);
  return list;
}

export function ResponderInbox({ responder }: { responder: string }) {
  const tickets = useTickets();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const active = tickets.find((t) => t.id === activeId) || tickets[0];

  const send = () => {
    if (!active || !draft.trim()) return;
    ticketStore.reply(active.id, "responder", draft.trim());
    setDraft("");
  };

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-7xl">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-trust/15 text-trust">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">Responder console</h2>
          <p className="text-sm text-muted-foreground">
            Signed in as <span className="font-semibold">{responder}</span> · Reply to escalations from users.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Inbox className="h-3 w-3" /> Inbox · {tickets.length}
          </div>
          {tickets.length === 0 && (
            <div className="rounded-xl bg-card p-4 text-xs text-muted-foreground ring-1 ring-border">
              No active escalations. When a user requests human review you'll see it here.
            </div>
          )}
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveId(t.id)}
              className={`flex w-full flex-col gap-1 rounded-xl bg-card p-3 text-left ring-1 ${
                active?.id === t.id ? "ring-primary" : "ring-border hover:bg-accent"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-semibold">
                  <User className="h-3 w-3" /> {t.user}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    t.status === "open"
                      ? "bg-warning/15 text-warning"
                      : t.status === "in_progress"
                        ? "bg-trust/15 text-trust"
                        : "bg-success/15 text-success"
                  }`}
                >
                  {t.status.replace("_", " ")}
                </span>
              </div>
              <p className="line-clamp-2 text-xs text-muted-foreground">{t.message}</p>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3" /> {new Date(t.createdAt).toLocaleString()}
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
          {active ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{active.user}</span>
                {active.location && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <MapPin className="h-3 w-3" /> {active.location.lat.toFixed(3)}, {active.location.lng.toFixed(3)}
                  </span>
                )}
                <button
                  onClick={() => ticketStore.resolve(active.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg bg-success/15 px-2 py-1 text-[11px] font-semibold text-success hover:bg-success/25"
                >
                  <CheckCircle2 className="h-3 w-3" /> Mark resolved
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-muted/40 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Original request
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{active.message}</p>
                </div>
                {active.replies.map((r, i) => (
                  <div
                    key={i}
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                      r.from === "responder"
                        ? "ml-auto bg-primary text-primary-foreground"
                        : "bg-muted"
                    }`}
                  >
                    {r.text}
                    <div className={`mt-1 text-[10px] ${r.from === "responder" ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                      {new Date(r.at).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={2}
                  placeholder="Type your reply to the user…"
                  className="flex-1 resize-none rounded-xl bg-muted px-3 py-2 text-sm outline-none"
                />
                <button
                  onClick={send}
                  disabled={!draft.trim()}
                  className="grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
                  aria-label="Send reply"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">
              Select a ticket from the inbox.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
