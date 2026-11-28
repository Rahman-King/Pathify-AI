import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { PhoneCall, Siren, ShieldAlert, Save, MapPin, Plus } from "lucide-react";

const KEY = "pathify-sos-contacts";

interface Contact {
  label: string;
  number: string;
}

const DEFAULTS: Contact[] = [
  { label: "Emergency (Universal)", number: "112" },
  { label: "Fire", number: "101" },
  { label: "Ambulance", number: "108" },
  { label: "Police", number: "100" },
];

export function SOSPage() {
  const [contacts, setContacts] = useState<Contact[]>(DEFAULTS);
  const [customLabel, setCustomLabel] = useState("My emergency contact");
  const [customNumber, setCustomNumber] = useState("");
  const [pressed, setPressed] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setContacts(JSON.parse(raw));
    } catch {}
  }, []);

  const save = (next: Contact[]) => {
    setContacts(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const addContact = () => {
    if (!customNumber.trim()) return;
    save([...contacts, { label: customLabel || "Contact", number: customNumber.trim() }]);
    setCustomNumber("");
  };

  const removeContact = (i: number) => save(contacts.filter((_, idx) => idx !== i));

  const triggerSOS = () => {
    setPressed(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => {},
      );
    }
    // Auto-call the first/custom contact after a 3s window for safety
    const primary = contacts.find((c) => c.label.toLowerCase().includes("my")) || contacts[0];
    if (primary && typeof window !== "undefined") {
      setTimeout(() => {
        window.location.href = `tel:${primary.number}`;
      }, 1500);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-4xl"
    >
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-danger/15 text-danger">
          <Siren className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">SOS — Emergency dispatch</h2>
          <p className="text-sm text-muted-foreground">
            One tap to call your primary contact. Configure your own number below.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-3xl bg-gradient-to-br from-danger via-red-600 to-red-800 p-8 text-center text-white shadow-2xl shadow-danger/30">
        <motion.button
          onClick={triggerSOS}
          whileTap={{ scale: 0.95 }}
          className="relative mx-auto grid h-44 w-44 place-items-center rounded-full bg-white text-danger shadow-2xl"
          aria-label="Trigger SOS"
        >
          <motion.span
            className="absolute inset-0 rounded-full bg-white/40"
            animate={{ scale: [1, 1.5], opacity: [0.6, 0] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          />
          <span className="relative text-2xl font-black tracking-widest">SOS</span>
        </motion.button>
        <p className="mt-6 text-sm text-white/90">
          {pressed
            ? "Dispatching… connecting you to your primary contact in a moment."
            : "Hold ready — tap once to dispatch."}
        </p>
        {coords && (
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs">
            <MapPin className="h-3 w-3" /> {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
          </p>
        )}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {contacts.map((c, i) => (
          <div
            key={i}
            className="flex items-center justify-between rounded-2xl bg-card p-4 ring-1 ring-border"
          >
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {c.label}
              </div>
              <div className="mt-0.5 text-lg font-bold">{c.number}</div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`tel:${c.number}`}
                className="grid h-10 w-10 place-items-center rounded-xl bg-success text-white"
                aria-label={`Call ${c.label}`}
              >
                <PhoneCall className="h-4 w-4" />
              </a>
              {i >= DEFAULTS.length && (
                <button
                  onClick={() => removeContact(i)}
                  className="rounded-xl px-2 py-1 text-xs text-muted-foreground hover:text-danger"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-border">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="h-4 w-4 text-primary" /> Add your personal emergency contact
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            className="rounded-xl border-2 border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            placeholder="Label"
          />
          <input
            value={customNumber}
            onChange={(e) => setCustomNumber(e.target.value)}
            className="rounded-xl border-2 border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            placeholder="+1 555 0100"
            type="tel"
          />
          <button
            onClick={addContact}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          <Save className="mr-1 inline h-3 w-3" /> Saved locally on this device.
        </p>
      </div>
    </motion.div>
  );
}
