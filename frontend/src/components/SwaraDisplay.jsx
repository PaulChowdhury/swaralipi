import React from "react";

export default function SwaraDisplay({ notes, script }) {
  if (!notes.length) {
    return <p style={{ color: "#8b949e" }}>Capture a browser tab or upload an audio file to see the swaras here.</p>;
  }

  return (
    <div className="swara-grid">
      {notes.map((n, idx) => (
        <div key={idx} className="swara-pill" title={`${n.avgHz} Hz`}>
          <div className="label">{script === "devanagari" ? n.swaraDevanagari : n.swara}</div>
          <div className="time">{n.startTime}s</div>
        </div>
      ))}
    </div>
  );
}
