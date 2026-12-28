import { useEffect, useState } from "react";

const STAGES = [
  { maxSec: 3, label: "Uploading audio capture...", detail: "Sending clip to backend" },
  { maxSec: 25, label: "Isolating vocals with Demucs...", detail: "Removing tanpura, tabla & background bleed" },
  { maxSec: 45, label: "Extracting pitch & swaras with SwiftF0...", detail: "Centering Sa octave and smoothing notes" },
  { maxSec: Infinity, label: "Finalizing notation...", detail: "Almost done — heavy clips can take up to ~60s" },
];

export default function AnalyzeProgressModal({ isOpen, title = "Analyzing Audio" }) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStageIndex = STAGES.findIndex((s) => elapsedSec < s.maxSec);
  const currentStage = STAGES[currentStageIndex === -1 ? STAGES.length - 1 : currentStageIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-900 p-6 shadow-2xl">
        {/* Spinner + Title */}
        <div className="flex items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
          <h3 className="text-lg font-semibold text-white">{title}</h3>
        </div>

        {/* Active Stage */}
        <div className="mt-5 rounded-xl bg-slate-800/80 p-4">
          <p className="font-medium text-amber-400">{currentStage.label}</p>
          <p className="mt-1 text-sm text-slate-400">{currentStage.detail}</p>
        </div>

        {/* Step Dots */}
        <div className="mt-4 flex items-center gap-2">
          {STAGES.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                idx <= currentStageIndex ? "bg-amber-400" : "bg-slate-700"
              }`}
            />
          ))}
        </div>

        {/* Elapsed Timer */}
        <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
          <span>Elapsed: {elapsedSec}s</span>
          <span>Typically 20–45s on CPU</span>
        </div>
      </div>
    </div>
  );
}