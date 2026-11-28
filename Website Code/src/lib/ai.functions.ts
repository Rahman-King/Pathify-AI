import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3-flash-preview";

// In-process dedupe + tiny rate-limit. Survives within a warm worker invocation
// to suppress double-clicks; cold starts simply skip the cache (safe).
const _inflight = new Map<string, Promise<unknown>>();
const _lastCallAt = new Map<string, number>();
const _MIN_GAP_MS = 800;

async function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = _inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const last = _lastCallAt.get(key) || 0;
  const wait = Math.max(0, _MIN_GAP_MS - (Date.now() - last));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const p = fn().finally(() => {
    _inflight.delete(key);
    _lastCallAt.set(key, Date.now());
  });
  _inflight.set(key, p);
  return p;
}

async function callGemini(
  messages: { role: "system" | "user" | "assistant"; content: string }[],
  jsonMode = false,
) {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Missing LOVABLE_API_KEY");
  const res = await fetch(GATEWAY, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 429) throw new Error("AI is rate-limited. Try again in a moment.");
    if (res.status === 402) throw new Error("AI credits exhausted. Add credits to continue.");
    throw new Error(`AI error ${res.status}: ${t.slice(0, 200)}`);
  }
  const j = await res.json();
  return (j.choices?.[0]?.message?.content as string) ?? "";
}

/* ---------------- Analyze crisis document ---------------- */

const AnalyzeInput = z.object({
  text: z.string().min(1),
  language: z.string().default("English"),
});

export const analyzeCrisis = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => AnalyzeInput.parse(d))
  .handler(async ({ data }) => {
    return dedupe(`analyze:${data.language}:${data.text.slice(0, 200)}`, async () => {
    const system = `You are Pathify, a calm, accurate AI that translates dense crisis documents into a clear action plan.
Respond ONLY with valid JSON, in ${data.language}, matching this exact schema:
{
  "summary": string,
  "actions": [{
    "id": string, "title": string, "detail": string,
    "category": "Safety"|"Medical"|"Logistics"|"Identity"|"Communication",
    "priority": "Critical"|"High"|"Normal",
    "priorityScore": number, "confidenceScore": number,
    "source": string, "humanReviewRequired": boolean
  }],
  "criticalDeadlines": [{ "label": string, "due": string, "overdue": boolean }],
  "risksOfInaction": string[],
  "secondaryHazards": string[]
}
Rules:
- 4 to 6 actions, sorted by priorityScore desc.
- priorityScore and confidenceScore between 0 and 100.
- "source" must be a verbatim sentence from the input document.
- humanReviewRequired=true for medical, legal, or final evacuation decisions.
- 1-3 critical deadlines, 2-4 risks, 2-4 secondary hazards.`;

    const content = await callGemini(
      [
        { role: "system", content: system },
        { role: "user", content: `Crisis document:\n\n${data.text}` },
      ],
      true,
    );

      try {
        const parsed = JSON.parse(content);
        // Normalize ids
        parsed.actions = (parsed.actions || []).map((a: Record<string, unknown>, i: number) => ({
          ...a,
          id: (a.id as string) || `a${i + 1}`,
        }));
        return parsed;
      } catch {
        throw new Error("AI returned malformed JSON. Try again.");
      }
    });
  });

/* ---------------- OCR image to text (Gemini Vision) ---------------- */

const OcrInput = z.object({
  imageDataUrl: z.string().startsWith("data:"),
  filename: z.string().optional(),
});

export const ocrImage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => OcrInput.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const isPdf = data.imageDataUrl.startsWith("data:application/pdf");
    const userContent: Array<Record<string, unknown>> = [
      {
        type: "text",
        text: "Transcribe all visible text from this document verbatim. Preserve structure, headings, bullets, and line breaks. Return only the transcribed text — no commentary.",
      },
    ];
    if (isPdf) {
      userContent.push({
        type: "file",
        file: { filename: data.filename || "document.pdf", file_data: data.imageDataUrl },
      });
    } else {
      userContent.push({ type: "image_url", image_url: { url: data.imageDataUrl } });
    }

    const res = await fetch(GATEWAY, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: userContent }],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OCR error ${res.status}: ${t.slice(0, 200)}`);
    }
    const j = await res.json();
    const text = (j.choices?.[0]?.message?.content as string) ?? "";
    return { text: text.trim() };
  });

/* ---------------- Chat assistant ---------------- */

const ChatInput = z.object({
  messages: z.array(
    z.object({ role: z.enum(["user", "assistant"]), content: z.string() }),
  ),
  language: z.string().default("English"),
});

export const chatReply = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => ChatInput.parse(d))
  .handler(async ({ data }) => {
    const system = `You are Pathify's calm, concise crisis assistant. Reply in ${data.language}.
- Be short (1-3 sentences) unless the user asks for detail.
- For medical, legal, or final evacuation calls, always recommend a certified human responder.
- Never invent statistics. Be honest when you're unsure.`;
    const content = await callGemini([
      { role: "system", content: system },
      ...data.messages,
    ]);
    return { reply: content.trim() };
  });
