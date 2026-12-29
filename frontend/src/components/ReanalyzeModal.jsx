import React, { useState, useEffect } from "react";
import { TONICS } from "../constants/music";

const RAAG_OPTIONS = [
  "Auto",
  "Megh Malhar",
  "Bilawal",
  "Kalyan (Yaman)",
  "Khamaj",
  "Kafi",
  "Asavari",
  "Bhairavi",
  "Bhairav",
  "Purvi",
  "Marwa",
  "Todi",
  "Bhupali",
  "Malkauns",
  "Chromatic",
];

const SENSITIVITY_OPTIONS = [
  { label: "Low", value: 0.55, hint: "Stricter, fewer false blips" },
  { label: "Normal", value: 0.45, hint: "Balanced default" },
  { label: "High", value: 0.30, hint: "Catches softer meends & decays" },
];

export default function ReanalyzeModal({
  isOpen,
  onClose,
  onAnalyze,
  audioTitle,
  initialTonic,
  initialAutoDetectSa,
  initialRaag,
  initialSmoothingMs,
  initialAutoSmoothing,
  initialConfidenceThreshold = 0.45,
  smoothingSuggestion,
}) {
  const [tonic, setTonic] = useState(initialTonic);
  const [autoDetectSa, setAutoDetectSa] = useState(initialAutoDetectSa);
  const [raag, setRaag] = useState(initialRaag);
  const [smoothingMs, setSmoothingMs] = useState(initialSmoothingMs);
  const [autoSmoothing, setAutoSmoothing] = useState(initialAutoSmoothing);
  const [confidenceThreshold, setConfidenceThreshold] = useState(initialConfidenceThreshold);

  useEffect(() => {
    if (isOpen) {
      setTonic(initialTonic);
      setAutoDetectSa(initialAutoDetectSa);
      setRaag(initialRaag);
      setSmoothingMs(initialSmoothingMs);
      setAutoSmoothing(initialAutoSmoothing);
      setConfidenceThreshold(initialConfidenceThreshold);
    }
  }, [
    isOpen,
    initialTonic,
    initialAutoDetectSa,
    initialRaag,
    initialSmoothingMs,
    initialAutoSmoothing,
    initialConfidenceThreshold,
  ]);

  if (!isOpen) return null;

  function handleSubmit(e) {
    e.preventDefault();
    onAnalyze({
      tonic,
      autoDetectSa,
      raag,
      smoothingMs,
      autoSmoothing,
      confidenceThreshold,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#13161c] border border-[#222733] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#222733]">
          <h3 className="text-sm font-semibold text-gray-100">Reanalyze Recording</h3>
          <p className="text-[11px] text-gray-400 mt-0.5 truncate">
            {audioTitle || "Captured Recording"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          {/* Tonic (Sa) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] text-gray-400">Tonic (Sa) Reference</label>
              <button
                type="button"
                onClick={() => setAutoDetectSa((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
                  autoDetectSa
                    ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                    : "bg-[#181c24] border-[#252b38] text-gray-400 hover:text-gray-200"
                }`}
              >
                Auto
              </button>
            </div>
            <select
              value={tonic}
              onChange={(e) => {
                setAutoDetectSa(false);
                setTonic(e.target.value);
              }}
              className={`w-full bg-[#0f1217] border border-[#252b38] rounded-md px-2.5 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-500 ${
                autoDetectSa ? "opacity-60" : ""
              }`}
            >
              {TONICS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Raag / Thaat */}
          <div>
            <label className="block text-[11px] text-gray-400 mb-1.5">Raag / Thaat Scale</label>
            <select
              value={raag}
              onChange={(e) => setRaag(e.target.value)}
              className="w-full bg-[#0f1217] border border-[#252b38] rounded-md px-2.5 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-500"
            >
              {RAAG_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r === "Auto" ? "Auto-Detect Thaat / Raag" : r}
                </option>
              ))}
            </select>
          </div>

          {/* Sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] text-gray-400">Pitch Sensitivity</label>
              <span className="text-[10px] text-gray-500">
                {SENSITIVITY_OPTIONS.find((o) => Math.abs(o.value - confidenceThreshold) < 0.01)?.hint ||
                  `Threshold: ${confidenceThreshold}`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#0f1217] border border-[#252b38] rounded-lg p-1">
              {SENSITIVITY_OPTIONS.map((opt) => {
                const active = Math.abs(opt.value - confidenceThreshold) < 0.01;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setConfidenceThreshold(opt.value)}
                    className={`py-1.5 rounded-md text-xs font-medium transition ${
                      active
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/50"
                        : "text-gray-400 hover:text-gray-200 border border-transparent"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note Smoothing */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-gray-400">Note Smoothing</span>
              <div className="flex items-center gap-2">
                <span className="text-amber-400 font-medium">
                  {autoSmoothing ? `Auto (${smoothingMs} ms)` : `${smoothingMs} ms`}
                </span>
                <button
                  type="button"
                  onClick={() => setAutoSmoothing((v) => !v)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
                    autoSmoothing
                      ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                      : "bg-[#181c24] border-[#252b38] text-gray-400 hover:text-gray-200"
                  }`}
                >
                  Auto
                </button>
              </div>
            </div>
            <input
              type="range"
              min={20}
              max={300}
              step={10}
              value={smoothingMs}
              onChange={(e) => {
                if (autoSmoothing) setAutoSmoothing(false);
                setSmoothingMs(Number(e.target.value));
              }}
              className={`w-full swara-slider ${autoSmoothing ? "opacity-60" : ""}`}
            />
            {smoothingSuggestion?.ms && (
              <div className="text-[10px] text-gray-500 mt-1">
                Suggested: {smoothingSuggestion.ms} ms
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#222733]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#181c24] border border-[#252b38] text-gray-300 hover:border-gray-500 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#071510] transition"
            >
              Analyze
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
