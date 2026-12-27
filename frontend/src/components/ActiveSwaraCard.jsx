import React from "react";
import { FULL_NAME_MAP } from "../constants/music";
import { formatSwara } from "../utils/notation";

export default function ActiveSwaraCard({ activeNote, script, isPlaying, isRecording, contourPath, selectedIdx }) {
  const activePoint = contourPath?.pts?.[selectedIdx];
  const centsOffsetPct = Math.max(0, Math.min(100, 50 + (activeNote.cents || 0)));

  return (
    <div className="bg-[#13161c] border border-[#222733] rounded-xl p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-[#0d1f19] border border-emerald-500/40 flex items-center justify-center text-emerald-400 text-2xl font-bold">
            {formatSwara(activeNote, script)}
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-gray-400 font-medium">
              {FULL_NAME_MAP[activeNote.swara?.replace(/[.']/g, "")] || "SWARA"}{" "}
              <span className="text-gray-500 ml-1">
                {activeNote.octave > 0 ? "Taar (High)" : activeNote.octave < 0 ? "Mandra (Low)" : "Madhya (Mid)"}
              </span>
            </div>
            <div className="text-2xl font-bold tracking-tight mt-0.5">
              {Number(activeNote.hz || 0).toFixed(1)}{" "}
              <span className="text-sm font-normal text-gray-400">Hz</span>{" "}
              <span className="text-xs font-medium text-emerald-400 ml-2">
                {activeNote.cents >= 0 ? `+${activeNote.cents}` : activeNote.cents} cents
              </span>
            </div>
            <div className="mt-2 w-44 relative h-1 bg-[#252b38] rounded-full">
              <div
                className="w-2.5 h-2.5 rounded-full bg-amber-400 absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                style={{ left: `${centsOffsetPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[11px] uppercase tracking-widest text-gray-400 border border-[#252b38] bg-[#0f1217] px-2.5 py-1 rounded-md">
            {isPlaying ? "PLAYING" : isRecording ? "LISTENING" : "STANDBY"}
          </span>
        </div>
      </div>

      <div className="bg-[#0e1116] border border-[#1f2430] rounded-lg p-3">
        <div className="flex items-center justify-between text-[11px] text-gray-400 mb-2">
          <span>Real-Time Pitch Contour (Meend / Glides)</span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Pitch Curve
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Active Note
            </span>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="flex flex-col justify-between text-[9px] text-gray-500 py-3 pr-1 text-right w-6">
            {["Ni", "Dha", "Pa", "Ma'", "Ga", "Re", "Sa"].map((lbl) => (
              <span key={lbl}>{lbl}</span>
            ))}
          </div>
          <svg viewBox="0 0 760 190" className="w-full h-48 overflow-visible">
            {[0, 1, 2, 3, 4, 5, 6].map((row) => (
              <line
                key={row}
                x1="0"
                x2="760"
                y1={16 + row * 26.3}
                y2={16 + row * 26.3}
                stroke="#1b202b"
                strokeWidth="1"
              />
            ))}
            {contourPath?.d && (
              <path d={contourPath.d} fill="none" stroke="#2dd4bf" strokeWidth="2.5" strokeLinecap="round" />
            )}
            {activePoint && (
              <circle cx={activePoint.x} cy={activePoint.y} r="5" fill="#f59e0b" stroke="#0e1116" strokeWidth="2" />
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}