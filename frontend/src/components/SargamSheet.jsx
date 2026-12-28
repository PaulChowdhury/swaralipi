import React from "react";
import { TAAL_CONFIG } from "../constants/music";
import { formatSwara, formatTimeMMSS } from "../utils/notation";

export default function SargamSheet({
  songTitle,
  subtitleMeta,
  sheetView,
  setSheetView,
  notes,
  phraseRows,
  taalCycles,
  hasRealTimestamps,
  selectedIdx,
  script,
  isPlaying,
  onPlayNotes,
  onCopy,
  onClear,
  onDownloadPdf,
  onSelectNote,
  playbackMode,
  setPlaybackMode,
}) {
  return (
    <div className="bg-[#13161c] border border-[#222733] rounded-xl p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-100">{songTitle}</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            <span className="text-amber-400">{subtitleMeta}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md bg-[#0f1217] border border-[#252b38] p-0.5 text-[11px] font-medium">
            {[
              { id: "phrase", label: "Phrase" },
              { id: "teentaal", label: "Teentaal" },
              { id: "keherwa", label: "Keherwa" },
              { id: "dadra", label: "Dadra" },
            ].map((v) => (
              <button
                key={v.id}
                onClick={() => setSheetView(v.id)}
                className={`px-2.5 py-1 rounded transition ${
                  sheetView === v.id
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "text-gray-400 hover:text-gray-200 border border-transparent"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <button
            onClick={onPlayNotes}
            disabled={!notes.length}
            className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition flex items-center gap-1.5 ${
              isPlaying
                ? "bg-red-500/20 border-red-500/50 text-red-300 hover:bg-red-500/30"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
            }`}
          >
            {isPlaying ? "■ Stop" : "▶ Play"}
          </button>
          <div className="flex items-center bg-[#0f1217] border border-[#252b38] rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPlaybackMode("notes")}
              className={`px-2.5 py-1 rounded-md transition ${
                playbackMode === "notes"
                  ? "bg-amber-500/20 text-amber-300 font-medium"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              Notes
            </button>
            <button
              type="button"
              onClick={() => setPlaybackMode("glide")}
              className={`px-2.5 py-1 rounded-md transition ${
                playbackMode === "glide"
                  ? "bg-emerald-500/20 text-emerald-300 font-medium"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              Glide
            </button>
          </div>
          <button
            onClick={onCopy}
            className="px-3 py-1.5 rounded-md bg-[#1b202b] hover:bg-[#252c3b] border border-[#2a3140] text-xs text-gray-200"
          >
            Copy
          </button>
          <button
            onClick={onClear}
            className="px-3 py-1.5 rounded-md bg-[#1b202b] hover:bg-[#252c3b] border border-[#2a3140] text-xs text-gray-200"
          >
            Clear
          </button>
          <button
            onClick={onDownloadPdf}
            className="px-3 py-1.5 rounded-md bg-[#2a2214] hover:bg-amber-500 hover:text-[#0b0d11] border border-amber-500/50 text-xs text-amber-400 font-medium transition"
          >
            ↓ Export PDF
          </button>
        </div>
      </div>

      {sheetView === "phrase" && (
        <div className="flex flex-col gap-2.5">
          {phraseRows.map((row, rIdx) => (
            <div key={row.startIdx} className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-gray-500 w-10 shrink-0">
                {hasRealTimestamps ? formatTimeMMSS(row.time) : `P${rIdx + 1}`}
              </span>
              <div className="flex flex-wrap gap-2 flex-1">
                {row.items.map((n, j) => {
                  const idx = row.startIdx + j;
                  const isSelected = idx === selectedIdx;
                  return (
                    <button
                      key={idx}
                      onClick={() => onSelectNote(idx, n)}
                      className={`relative min-w-[3.25rem] px-3 h-10 rounded-lg border text-sm font-semibold transition flex flex-col items-center justify-center ${
                        isSelected
                          ? "bg-[#251f11] border-amber-400 text-amber-300 shadow-sm shadow-amber-500/20"
                          : "bg-[#181c24] border-[#262c3a] text-gray-100 hover:border-gray-500"
                      }`}
                    >
                      {n.octave > 0 && <span className="w-1 h-1 rounded-full bg-amber-400 mb-0.5" />}
                      <span className="leading-none">{formatSwara(n, script)}</span>
                      {n.octave < 0 && <span className="w-1 h-1 rounded-full bg-amber-400 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {sheetView !== "phrase" && (
        <div className="flex flex-col gap-4">
          {taalCycles.map((cycle) => (
            <div
              key={cycle.cycleNum}
              className="bg-[#0f1217] border border-[#1f2430] rounded-xl p-3 flex flex-col gap-2"
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
                Avartan {cycle.cycleNum} · {TAAL_CONFIG[sheetView].label}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {cycle.vibhags.map((v, vIdx) => (
                  <div key={vIdx} className="border-l-2 border-amber-500/40 pl-2.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span
                        className={
                          v.marker === "×"
                            ? "text-amber-400 font-bold"
                            : v.marker === "0"
                              ? "text-emerald-400 font-semibold"
                              : "text-gray-400"
                        }
                      >
                        {v.marker === "×" ? "× (Sam)" : v.marker === "0" ? "0 (Khali)" : `${v.marker} (Tali)`}
                      </span>
                      <span className="text-gray-600">{v.size} beats</span>
                    </div>
                    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${v.size}, minmax(0, 1fr))` }}>
                      {Array.from({ length: v.size }).map((_, bIdx) => {
                        const n = v.items[bIdx];
                        const idx = v.startIdx + bIdx;
                        const isSelected = n && idx === selectedIdx;
                        if (!n) {
                          return (
                            <div
                              key={bIdx}
                              className="h-10 rounded-md border border-dashed border-[#222733] flex items-center justify-center text-gray-700 text-xs"
                            >
                              —
                            </div>
                          );
                        }
                        return (
                          <button
                            key={bIdx}
                            onClick={() => onSelectNote(idx, n)}
                            className={`relative h-10 rounded-md border text-xs font-semibold transition flex flex-col items-center justify-center ${
                              isSelected
                                ? "bg-[#251f11] border-amber-400 text-amber-300 shadow-sm shadow-amber-500/20"
                                : "bg-[#181c24] border-[#262c3a] text-gray-100 hover:border-gray-500"
                            }`}
                          >
                            {n.octave > 0 && <span className="w-1 h-1 rounded-full bg-amber-400 mb-0.5" />}
                            <span className="leading-none">{formatSwara(n, script)}</span>
                            {n.octave < 0 && <span className="w-1 h-1 rounded-full bg-amber-400 mt-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!notes.length && (
        <div className="text-center py-8 text-xs text-gray-500">
          No swaras yet. Capture a browser tab, upload an audio file, or pick a demo track.
        </div>
      )}

      <div className="text-[11px] text-gray-500 border-t border-[#1f2430] pt-3">
        <span className="text-gray-300">re ga dha ni</span> = Komal (Flat) ·{" "}
        <span className="text-amber-400">Ma&apos;</span> = Tivra (Sharp) ·{" "}
        <span className="text-amber-400">●</span> Dot Below = Mandra · Dot Above = Taar
      </div>
    </div>
  );
}