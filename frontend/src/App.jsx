import React, { useState } from "react";
import TabRecorder from "./components/TabRecorder";
import SwaraDisplay from "./components/SwaraDisplay";
import { analyzeAudioBlob, exportSargamPdf } from "./utils/api";

const TONICS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export default function App() {
  const [songTitle, setSongTitle] = useState("Untitled Song");
  const [saTonic, setSaTonic] = useState("C#");
  const [script, setScript] = useState("roman");
  const [useHpss, setUseHpss] = useState(false);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleAudio(blob, filename) {
    setError("");
    setLoading(true);
    try {
      const data = await analyzeAudioBlob(blob, filename, saTonic, useHpss);
      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleAudio(file, file.name);
  }

  async function handleDownloadPdf() {
    if (!notes.length) return;
    try {
      const romanNotes = notes.map((n) => n.swara);
      await exportSargamPdf(songTitle, saTonic, romanNotes);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="app">
      <header>
        <div>
          <h1>SwaraLipi स्वरलिपि</h1>
          <small style={{ color: "#8b949e" }}>Hindustani Swara Transcription</small>
        </div>
        <button
          className="secondary"
          onClick={() => setScript((s) => (s === "roman" ? "devanagari" : "roman"))}
        >
          {script === "roman" ? "सा रे ग" : "Sa Re Ga"}
        </button>
      </header>

      <div className="card">
        <div className="controls">
          <input
            type="text"
            value={songTitle}
            onChange={(e) => setSongTitle(e.target.value)}
            placeholder="Song title"
          />
          <select value={saTonic} onChange={(e) => setSaTonic(e.target.value)}>
            {TONICS.map((t) => (
              <option key={t} value={t}>
                Sa: {t}
              </option>
            ))}
          </select>
          <label style={{ fontSize: "0.9rem", color: "#c9d1d9" }}>
            <input
              type="checkbox"
              checked={useHpss}
              onChange={(e) => setUseHpss(e.target.checked)}
            />{" "}
            Filter drums (HPSS)
          </label>
        </div>

        <div className="controls" style={{ marginTop: "1rem" }}>
          <TabRecorder onAudioReady={handleAudio} disabled={loading} />
          <label style={{ display: "inline-block" }}>
            <span className="secondary" style={{ display: "inline-block", padding: "0.55rem 1rem", borderRadius: "8px", border: "1px solid #30363d", background: "#21262d", cursor: "pointer" }}>
              Upload Audio File
            </span>
            <input type="file" accept="audio/*" onChange={handleFileUpload} hidden />
          </label>
          <button className="secondary" onClick={handleDownloadPdf} disabled={!notes.length}>
            Download PDF
          </button>
        </div>

        {loading && <p style={{ color: "#fbbf24" }}>Analyzing audio with librosa...</p>}
        {error && <p className="error">{error}</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Detected Swaras ({notes.length})</h3>
        <SwaraDisplay notes={notes} script={script} />
      </div>
    </div>
  );
}
