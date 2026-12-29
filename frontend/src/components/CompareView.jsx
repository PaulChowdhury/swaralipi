import React, { useState, useMemo } from "react";
import { formatSwara } from "../utils/notation";

function bucketNotes(notes, bucketSec = 3) {
  const map = new Map();
  notes.forEach((n) => {
    const b = Math.floor((n.time || 0) / bucketSec) * bucketSec;
    if (!map.has(b)) map.set(b, []);
    map.get(b).push(n);
  });
  return map;
}

function formatTimeBucket(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function formatRunLabel(run, idx) {
  const tag = idx === 0 ? "Latest" : `Run ${idx + 1}`;
  const scale = run.raag && run.raag !== "Auto" ? `${run.raag} (Locked)` : run.detectedThaat;
  return `${tag} · ${run.smoothingMs} ms · ${scale}`;
}

export default function CompareView({
  history,
  script,
  onUseRun,
  onPlayRun,
  playingRunId,
  hasAudio,
  onPlayOriginal,
  isPlayingOriginal,
  onClose,
}) {
  const [leftId, setLeftId] = useState(history[0]?.id);
  const [rightId, setRightId] = useState(history[1]?.id ?? history[0]?.id);

  const leftRun = history.find((r) => r.id === leftId) || history[0];
  const rightRun = history.find((r) => r.id === rightId) || history[1] || history[0];

  const { leftMap, rightMap, buckets } = useMemo(() => {
    const lMap = bucketNotes(leftRun?.notes || []);
    const rMap = bucketNotes(rightRun?.notes || []);
    const allBuckets = Array.from(new Set([...lMap.keys(), ...rMap.keys()])).sort((a, b) => a - b);
    return { leftMap: lMap, rightMap: rMap, buckets: allBuckets };
  }, [leftRun, rightRun]);

  if (!leftRun || !rightRun) return null;

  function renderNotesRow(notes = [], otherNotes = []) {
    if (!notes.length) {
      return <span className="text-[10px] text-gray-600 italic">—</span>;
    }
    const otherSet = new Set(otherNotes.map((n) => `${n.swara}:${n.octave}`));
    return notes.map((n, i) => {
      const differs = !otherSet.has(`${n.swara}:${n.octave}`);
      const octColor =
        n.octave < 0
          ? "border-t-sky-400"
          : n.octave > 0
          ? "border-t-amber-400"
          : "border-t-emerald-400";
      return (
        <div
          key={i}
          className={`px-2 py-1 rounded border text-center min-w-[44px] border-t-2 ${octColor} ${
            differs
              ? "bg-amber-500/15 border-amber-500/50 text-amber-200"
              : "bg-[#181c24] border-[#252b38] text-gray-100"
          }`}
        >
          <div className="text-xs font-semibold leading-tight">{formatSwara(n, script)}</div>
          <div className="text-[9px] text-gray-400">{(n.duration || 0).toFixed(1)}s</div>
        </div>
      );
    });
  }

  return (
    <div className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222733] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-100">Compare Analyses</h2>
          <p className="text-[11px] text-gray-400">
            Amber chips highlight notes that differ from the opposite column in the same time window.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasAudio && (
            <button
              type="button"
              onClick={onPlayOriginal}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isPlayingOriginal
                  ? "bg-red-500/20 border-red-500/50 text-red-300 hover:bg-red-500/30"
                  : "bg-sky-500/15 border-sky-500/50 text-sky-300 hover:bg-sky-500/25"
              }`}
            >
              {isPlayingOriginal ? "■ Stop Original" : "▶ Play Original"}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#181c24] border border-[#252b38] text-gray-300 hover:border-gray-500 transition"
          >
            Back to Sheet
          </button>
        </div>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { run: leftRun, value: leftId, setter: setLeftId },
          { run: rightRun, value: rightId, setter: setRightId },
        ].map(({ run, value, setter }, colIdx) => (
          <div
            key={colIdx}
            className="bg-[#0f1217] border border-[#222733] rounded-lg p-3 flex flex-col gap-2"
          >
            <select
              value={value}
              onChange={(e) => setter(Number(e.target.value))}
              className="w-full bg-[#181c24] border border-[#252b38] rounded-md px-2.5 py-1.5 text-xs text-gray-200 focus:outline-none focus:border-amber-500"
            >
              {history.map((r, i) => (
                <option key={r.id} value={r.id}>
                  {formatRunLabel(r, i)}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-400">
                {run.notes.length} Swaras · Tonic {run.tonic} · {run.smoothingMs} ms
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlayRun(run)}
                  className="px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30 transition"
                >
                  {playingRunId === run.id ? "■ Stop" : "▶ Play"}
                </button>
                <button
                  type="button"
                  onClick={() => onUseRun(run)}
                  className="px-2.5 py-1 rounded text-[11px] font-medium bg-amber-500/20 border border-amber-500/50 text-amber-300 hover:bg-amber-500/30 transition"
                >
                  Use This
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Aligned rows */}
      <div className="flex flex-col gap-2">
        {buckets.map((b) => {
          const lNotes = leftMap.get(b) || [];
          const rNotes = rightMap.get(b) || [];
          return (
            <div
              key={b}
              className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start border-t border-[#1d222c] pt-2"
            >
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-mono text-gray-500 pt-1.5 w-10 shrink-0">
                  {formatTimeBucket(b)}
                </span>
                <div className="flex flex-wrap gap-1.5">{renderNotesRow(lNotes, rNotes)}</div>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[10px] font-mono text-gray-500 pt-1.5 w-10 shrink-0">
                  {formatTimeBucket(b)}
                </span>
                <div className="flex flex-wrap gap-1.5">{renderNotesRow(rNotes, lNotes)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
