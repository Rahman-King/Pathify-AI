import { useState } from "react";
import { motion } from "framer-motion";
import { Mail, Send, Phone, User as UserIcon, MessageSquare, CheckCircle2, Loader2 } from "lucide-react";

export function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || !form.message.trim()) {
      setError("Please fill in all fields.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError("Please enter a valid email address.");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("https://formsubmit.co/ajax/rahman.basaayir@gmail.com", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone,
          message: form.message,
          _subject: `Pathify Contact — ${form.name}`,
          _template: "table",
        }),
      });
      if (!res.ok) throw new Error("Send failed");
      setStatus("sent");
      setForm({ name: "", email: "", phone: "", message: "" });
    } catch (err) {
      setStatus("error");
      setError("Couldn't send right now. Opening your email client as a fallback.");
      const body = `Name: ${form.name}\nEmail: ${form.email}\nPhone: ${form.phone}\n\n${form.message}`;
      window.location.href = `mailto:rahman.basaayir@gmail.com?subject=${encodeURIComponent(
        "Pathify Contact"
      )}&body=${encodeURIComponent(body)}`;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="mx-auto w-full max-w-3xl p-5 md:p-8"
    >
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary">
          <Mail className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Contact us</h2>
          <p className="text-sm text-muted-foreground">
            Questions, feedback or issues? Send us a message and we'll reply by email.
          </p>
        </div>
      </div>

      {status === "sent" ? (
        <div className="rounded-2xl border border-green-500/30 bg-green-500/10 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-green-500" />
          <h3 className="mt-3 text-lg font-semibold">Message sent</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Thanks — we received your message and will get back to you shortly.
          </p>
          <button
            onClick={() => setStatus("idle")}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Send another
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <Field label="Your name" icon={<UserIcon className="h-4 w-4" />}>
            <input
              value={form.name}
              onChange={update("name")}
              placeholder="Jane Doe"
              className="w-full rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border focus:outline-none focus:ring-primary"
              maxLength={100}
              required
            />
          </Field>
          <Field label="Email" icon={<Mail className="h-4 w-4" />}>
            <input
              type="email"
              value={form.email}
              onChange={update("email")}
              placeholder="you@example.com"
              className="w-full rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border focus:outline-none focus:ring-primary"
              maxLength={255}
              required
            />
          </Field>
          <Field label="Contact number" icon={<Phone className="h-4 w-4" />}>
            <input
              type="tel"
              value={form.phone}
              onChange={update("phone")}
              placeholder="+1 555 123 4567"
              className="w-full rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border focus:outline-none focus:ring-primary"
              maxLength={32}
              required
            />
          </Field>
          <Field label="Message" icon={<MessageSquare className="h-4 w-4" />}>
            <textarea
              value={form.message}
              onChange={update("message")}
              placeholder="How can we help?"
              rows={6}
              className="w-full rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border focus:outline-none focus:ring-primary"
              maxLength={2000}
              required
            />
          </Field>

          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted-foreground">
              We'll only use your details to respond to this message.
            </p>
            <button
              type="submit"
              disabled={status === "sending"}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {status === "sending" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Sending…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> Send message
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </motion.div>
  );
}

function Field({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon} {label}
      </span>
      {children}
    </label>
  );
}
