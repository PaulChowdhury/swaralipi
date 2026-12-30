import React from "react";
import { FULL_NAME_MAP } from "../constants/music";
import { formatSwara } from "../utils/notation";

export default function ActiveSwaraCard({ activeNote, script, isPlaying, isRecording, contourPath, selectedIdx }) {
  const activePoint = contourPath?.pts?.[selectedIdx];
  const centsOffsetPct = Math.max(0, Math.min(100, 50 + (activeNote.cents || 0)));
  const activeLabel = formatSwara(activeNote, script);

  // Keep the floating label inside the SVG bounds (0..760)
  const labelX = activePoint ? Math.max(24, Math.min(736, activePoint.x)) : 0;

  return (
    <div className="sticky top-[53px] z-20 lg:static bg-[#13161c]/95 backdrop-blur lg:bg-[#13161c] border border-[#222733] rounded-xl px-3.5 py-2.5 lg:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 lg:gap-4">
        <div className="flex items-center gap-3 lg:gap-4 min-w-0">
          <div className="w-10 h-10 lg:w-16 lg:h-16 rounded-lg lg:rounded-xl bg-[#0d1f19] border border-emerald-500/40 flex items-center justify-center text-emerald-400 text-lg lg:text-2xl font-bold shrink-0">
            {activeLabel}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] lg:text-[11px] uppercase tracking-wider text-gray-400 font-medium truncate">
              {FULL_NAME_MAP[activeNote.swara?.replace(/[.']/g, "")] || "SWARA"}{" "}
              <span className="text-gray-500 ml-1">
                {activeNote.octave > 0 ? "Taar" : activeNote.octave < 0 ? "Mandra" : "Madhya"}
                <span className="hidden lg:inline">
                  {activeNote.octave > 0 ? " (High)" : activeNote.octave < 0 ? " (Low)" : " (Mid)"}
                </span>
              </span>
            </div>
            <div className="text-base lg:text-2xl font-bold tracking-tight leading-tight lg:mt-0.5 flex items-baseline gap-1.5">
              <span>
                {Number(activeNote.hz || 0).toFixed(1)}{" "}
                <span className="text-[11px] lg:text-sm font-normal text-gray-400">Hz</span>
              </span>
              <span className="text-[11px] lg:text-xs font-medium text-emerald-400">
                {activeNote.cents >= 0 ? `+${activeNote.cents}` : activeNote.cents}¢
              </span>
            </div>
            <div className="hidden lg:block mt-2 w-44 relative h-1 bg-[#252b38] rounded-full">
              <div
                className="w-2.5 h-2.5 rounded-full bg-amber-400 absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150"
                style={{ left: `${centsOffsetPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span
            className={`text-[10px] lg:text-[11px] uppercase tracking-widest border px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-md ${
              isPlaying
                ? "text-amber-300 border-amber-500/40 bg-amber-500/10"
                : isRecording
                ? "text-emerald-300 border-emerald-500/40 bg-emerald-500/10"
                : "text-gray-400 border-[#252b38] bg-[#0f1217]"
            }`}
          >
            {isPlaying ? "PLAYING" : isRecording ? "LISTENING" : "STANDBY"}
          </span>
        </div>
      </div>

      {/* Pitch contour graph — desktop only so mobile stays sheet-first */}
      <div className="hidden lg:block bg-[#0e1116] border border-[#1f2430] rounded-lg p-3">
        <div className="flex items-center justify-between text-[11px] text-gray-400 mb-2">
          <span>Real-Time Pitch Contour (Meend / Glides)</span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Pitch Curve
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Active Note / Playhead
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

            {activePoint && isPlaying && (
              <rect
                x="0"
                y="12"
                width={Math.max(0, activePoint.x)}
                height="166"
                fill="rgba(245, 158, 11, 0.06)"
                className="transition-all duration-200 ease-linear"
              />
            )}

            {contourPath?.d && (
              <path d={contourPath.d} fill="none" stroke="#2dd4bf" strokeWidth="2.5" strokeLinecap="round" />
            )}

            {activePoint && (
              <g className="transition-transform duration-200 ease-out">
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1="10"
                  y2="180"
                  stroke={isPlaying ? "#f59e0b" : "rgba(245, 158, 11, 0.45)"}
                  strokeWidth={isPlaying ? "2" : "1.5"}
                  strokeDasharray={isPlaying ? undefined : "4 3"}
                />

                {isPlaying && (
                  <circle
                    cx={activePoint.x}
                    cy={activePoint.y}
                    r="11"
                    fill="rgba(245, 158, 11, 0.2)"
                    stroke="#f59e0b"
                    strokeWidth="1"
                  />
                )}

                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="5"
                  fill="#f59e0b"
                  stroke="#0e1116"
                  strokeWidth="2"
                />

                <g transform={`translate(${labelX}, 2)`}>
                  <rect x="-18" y="-12" width="36" height="18" rx="4" fill="#f59e0b" />
                  <text
                    x="0"
                    y="1"
                    textAnchor="middle"
                    fill="#0e1116"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {activeLabel}
                  </text>
                </g>
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
