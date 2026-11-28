import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Camera, RefreshCw, Download, AlertCircle, ImagePlus, X } from "lucide-react";

export function CameraCapture() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shots, setShots] = useState<string[]>([]);
  const [facing, setFacing] = useState<"user" | "environment">("environment");

  const start = async (mode: "user" | "environment" = facing) => {
    setError(null);
    try {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      setStream(s);
      setFacing(mode);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Camera access was blocked. Allow it in your browser settings.",
      );
    }
  };

  useEffect(() => {
    void start("environment");
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snap = () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    const data = c.toDataURL("image/jpeg", 0.85);
    setShots((s) => [data, ...s].slice(0, 9));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto w-full max-w-7xl"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Field camera</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Document on-the-ground conditions. Snapshots stay on your device.
          </p>
        </div>
        <button
          onClick={() => void start(facing === "user" ? "environment" : "user")}
          className="inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-border hover:bg-accent"
        >
          <RefreshCw className="h-4 w-4" /> Flip camera
        </button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-border">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {error && (
            <div className="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center text-white">
              <div>
                <AlertCircle className="mx-auto h-8 w-8 text-danger" />
                <p className="mt-3 text-sm font-medium">{error}</p>
                <button
                  onClick={() => void start()}
                  className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Try again
                </button>
              </div>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4 bg-gradient-to-t from-black/70 to-transparent p-4">
            <button
              onClick={snap}
              disabled={!stream}
              className="grid h-16 w-16 place-items-center rounded-full bg-white shadow-xl ring-4 ring-white/40 transition hover:scale-105 disabled:opacity-40"
              aria-label="Capture"
            >
              <Camera className="h-6 w-6 text-black" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ImagePlus className="h-4 w-4 text-primary" /> Captures ({shots.length})
          </div>
          {shots.length === 0 ? (
            <div className="mt-4 grid h-40 place-items-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
              No snapshots yet
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-3 gap-2">
              {shots.map((src, i) => (
                <div key={i} className="group relative aspect-square overflow-hidden rounded-lg ring-1 ring-border">
                  <img src={src} alt="capture" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/0 opacity-0 transition group-hover:bg-black/50 group-hover:opacity-100">
                    <a
                      href={src}
                      download={`pathify-${Date.now()}-${i}.jpg`}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-black"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    <button
                      onClick={() => setShots((s) => s.filter((_, j) => j !== i))}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-[11px] text-muted-foreground">
            Tip: photograph damaged routes, blocked exits, or visible smoke. Captures are kept on this device only.
          </p>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}
