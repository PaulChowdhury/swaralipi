import React from "react";
import { TONICS, DEMO_TRACKS } from "../constants/music";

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

export default function Sidebar({
  sourceMode,
  setSourceMode,
  canCaptureTab = true,
  isRecording,
  onStartCapture,
  fileInputRef,
  onFileChange,
  tonic,
  setTonic,
  autoDetectSa,
  setAutoDetectSa,
  raagOverride,
  setRaagOverride,
  leadIsolation,
  setLeadIsolation,
  isInstrumental,
  setIsInstrumental,
  smoothingMs,
  setSmoothingMs,
  autoSmoothing,
  setAutoSmoothing,
  smoothingSuggestion,
  songTitle,
  onLoadDemo,
}) {
  const showSuggestion =
    !autoSmoothing &&
    smoothingSuggestion?.ms &&
    Math.abs(smoothingSuggestion.ms - smoothingMs) >= 20;

  return (
    <aside className="lg:col-span-3 flex flex-col gap-4">
      <section className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Audio Source
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: "tab", label: "Tab" },
            { id: "mic", label: "Live Mic" },
            { id: "upload", label: "Upload" },
          ].map((item) => {
            const disabled = item.id === "tab" && !canCaptureTab;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && setSourceMode(item.id)}
                title={disabled ? "Tab capture is only available on desktop Chrome" : undefined}
                className={`py-2.5 rounded-lg border text-xs font-medium transition ${
                  disabled
                    ? "bg-[#13161c] border-[#1f2430] text-gray-600 opacity-50 cursor-not-allowed"
                    : sourceMode === item.id
                      ? "bg-[#221d12] border-amber-500/60 text-amber-400"
                      : "bg-[#181c24] border-[#252b38] text-gray-400 hover:text-gray-200"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-gray-400 bg-[#0f1217] border border-[#1f2430] rounded-lg p-2.5 leading-relaxed">
          {sourceMode === "tab" &&
            "Capture digital audio directly from Spotify Web or YouTube in Chrome via tab sharing."}
          {sourceMode === "mic" && (
            <>
              Record live acoustic sitar or vocals directly through your microphone.
              {!canCaptureTab && (
                <span className="block mt-1 text-[10px] text-amber-400/80">
                  Tab capture is desktop-only — play YouTube/Spotify on another device and listen via Live Mic.
                </span>
              )}
            </>
          )}
          {sourceMode === "upload" && (
            <>
              Upload an MP3, WAV, or M4A recording for automatic swara transcription.
              {!canCaptureTab && (
                <span className="block mt-1 text-[10px] text-amber-400/80">
                  Tab capture is desktop-only.
                </span>
              )}
            </>
          )}
        </div>

        <input ref={fileInputRef} type="file" accept="audio/*" onChange={onFileChange} className="hidden" />

        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={() => setIsInstrumental((v) => !v)}
            title="Toggle between Vocal and Instrumental (sitar, bansuri, violin)"
            className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition shrink-0 flex items-center gap-1.5 ${
              isInstrumental
                ? "bg-amber-500/20 border-amber-500 text-amber-300"
                : "bg-[#181c24] border-[#252b38] text-gray-300 hover:border-gray-500"
            }`}
          >
            <input
              type="checkbox"
              checked={isInstrumental}
              onChange={() => {}}
              className="accent-amber-500 pointer-events-none"
            />
            <span>Instrumental</span>
          </button>

          <button
            onClick={onStartCapture}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition ${
              isRecording
                ? "bg-red-500 hover:bg-red-400 text-white"
                : "bg-emerald-500 hover:bg-emerald-400 text-[#071510]"
            }`}
          >
            {isRecording ? "■ Stop & Analyze" : sourceMode === "upload" ? "↑ Choose File" : "▶ Start Listening"}
          </button>
        </div>
      </section>

      <section className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-3.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Pitch & Engine Controls
        </h2>

        <div>
          <label className="block text-[11px] text-gray-400 mb-1">Tonic (Sa) Reference</label>
          <select
            value={tonic}
            onChange={(e) => setTonic(e.target.value)}
            className="w-full bg-[#0f1217] border border-[#252b38] rounded-md px-2.5 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-500"
          >
            {TONICS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-300">Auto-Detect Sa</span>
          <button
            onClick={() => setAutoDetectSa((v) => !v)}
            className={`w-9 h-5 rounded-full p-0.5 transition ${autoDetectSa ? "bg-amber-500" : "bg-[#2a303d]"}`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                autoDetectSa ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div>
          <label className="block text-[11px] text-gray-400 mb-1">Raag / Thaat Scale</label>
          <select
            value={raagOverride}
            onChange={(e) => setRaagOverride(e.target.value)}
            className="w-full bg-[#0f1217] border border-[#252b38] rounded-md px-2.5 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-500"
          >
            {RAAG_OPTIONS.map((raag) => (
              <option key={raag} value={raag}>
                {raag === "Auto" ? "Auto-Detect Thaat / Raag" : raag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-gray-300">Lead Isolation (HPSS)</div>
            <div className="text-[10px] text-gray-500">Strip tabla/drums before tracking</div>
          </div>
          <button
            onClick={() => setLeadIsolation((v) => !v)}
            className={`w-9 h-5 rounded-full p-0.5 transition shrink-0 ${
              leadIsolation ? "bg-emerald-500" : "bg-[#2a303d]"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                leadIsolation ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>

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
          {showSuggestion && (
            <button
              type="button"
              onClick={() => setSmoothingMs(smoothingSuggestion.ms)}
              title={smoothingSuggestion.reason}
              className="mt-2 w-full text-left text-[11px] px-2.5 py-1.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition"
            >
              Try {smoothingSuggestion.ms} ms smoothing
            </button>
          )}
        </div>
      </section>

      <section className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Load Demo Track
        </h2>
        {DEMO_TRACKS.map((demo) => (
          <button
            key={demo.id}
            onClick={() => onLoadDemo(demo)}
            className={`text-left rounded-lg p-2.5 border transition ${
              songTitle === demo.title
                ? "bg-[#201c13] border-amber-500/50"
                : "bg-[#181c24] border-[#252b38] hover:border-gray-600"
            }`}
          >
            <div className="text-xs font-medium text-gray-100">{demo.title}</div>
            <div className="text-[10px] text-gray-400 mt-0.5">{demo.subtitle}</div>
          </button>
        ))}
      </section>
    </aside>
  );
}
