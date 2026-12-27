import React, { useState, useRef, useMemo, useEffect } from "react";
import { analyzeAudio, exportPdf } from "./utils/api";

const TONICS = [
  { label: "C (Safed 1) · 261.63 Hz", value: "C", hz: 261.63 },
  { label: "C# (Kali 1) · 277.18 Hz", value: "C#", hz: 277.18 },
  { label: "D (Safed 2) · 293.66 Hz", value: "D", hz: 293.66 },
  { label: "D# (Kali 2) · 311.13 Hz", value: "D#", hz: 311.13 },
  { label: "E (Safed 3) · 329.63 Hz", value: "E", hz: 329.63 },
  { label: "F (Safed 4) · 349.23 Hz", value: "F", hz: 349.23 },
  { label: "F# (Kali 3) · 369.99 Hz", value: "F#", hz: 369.99 },
  { label: "G (Safed 5) · 392.00 Hz", value: "G", hz: 392.0 },
  { label: "G# (Kali 4) · 415.30 Hz", value: "G#", hz: 415.3 },
  { label: "A (Safed 6) · 440.00 Hz", value: "A", hz: 440.0 },
  { label: "A# (Kali 5) · 466.16 Hz", value: "A#", hz: 466.16 },
  { label: "B (Safed 7) · 493.88 Hz", value: "B", hz: 493.88 },
];

const DEVANAGARI_MAP = {
  Sa: "सा",
  re: "रे॒",
  Re: "रे",
  ga: "ग॒",
  Ga: "ग",
  Ma: "म",
  "Ma'": "म॑",
  Pa: "प",
  dha: "ध॒",
  Dha: "ध",
  ni: "नि॒",
  Ni: "नि",
};

const FULL_NAME_MAP = {
  Sa: "SHADJA",
  re: "KOMAL RISHABH",
  Re: "SHUDDHA RISHABH",
  ga: "KOMAL GANDHAR",
  Ga: "SHUDDHA GANDHAR",
  Ma: "SHUDDHA MADHYAM",
  "Ma'": "TIVRA MADHYAM",
  Pa: "PANCHAM",
  dha: "KOMAL DHAIVAT",
  Dha: "SHUDDHA DHAIVAT",
  ni: "KOMAL NISHAD",
  Ni: "SHUDDHA NISHAD",
};

const SWARA_INDEX = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"];

const TAAL_CONFIG = {
  teentaal: { label: "Teentaal (16)", beats: 16, vibhags: [4, 4, 4, 4], markers: ["×", "2", "0", "3"] },
  keherwa: { label: "Keherwa (8)", beats: 8, vibhags: [4, 4], markers: ["×", "0"] },
  dadra: { label: "Dadra (6)", beats: 6, vibhags: [3, 3], markers: ["×", "0"] },
};

const DEMO_TRACKS = [
  {
    id: "yaman",
    title: "Raag Yaman — Alaap Phrase",
    subtitle: "Yaman · Kalyan Thaat · Sa = C#",
    tonic: "C#",
    notes: [
      { swara: "Ni", octave: -1, time: 0.4, hz: 261.6, cents: -4 },
      { swara: "Re", octave: 0, time: 1.2, hz: 311.1, cents: 2 },
      { swara: "Ga", octave: 0, time: 2.0, hz: 348.8, cents: -2 },
      { swara: "Ma'", octave: 0, time: 2.9, hz: 392.0, cents: 1 },
      { swara: "Pa", octave: 0, time: 3.8, hz: 415.3, cents: 0 },
      { swara: "Ma'", octave: 0, time: 4.5, hz: 392.0, cents: -3 },
      { swara: "Ga", octave: 0, time: 5.2, hz: 349.2, cents: 2 },
      { swara: "Re", octave: 0, time: 5.8, hz: 311.1, cents: -1 },
      { swara: "Ni", octave: -1, time: 7.4, hz: 261.6, cents: 0 },
      { swara: "Re", octave: 0, time: 8.2, hz: 311.1, cents: 3 },
      { swara: "Ga", octave: 0, time: 9.1, hz: 348.8, cents: -2 },
      { swara: "Ma'", octave: 0, time: 9.9, hz: 392.0, cents: 0 },
      { swara: "Dha", octave: 0, time: 10.8, hz: 466.1, cents: -4 },
      { swara: "Ni", octave: 0, time: 11.6, hz: 523.2, cents: 2 },
      { swara: "Sa", octave: 1, time: 12.4, hz: 554.4, cents: 0 },
      { swara: "Ni", octave: 0, time: 13.2, hz: 523.2, cents: -2 },
      { swara: "Dha", octave: 0, time: 15.0, hz: 466.1, cents: 1 },
      { swara: "Pa", octave: 0, time: 15.8, hz: 415.3, cents: 0 },
      { swara: "Ma'", octave: 0, time: 16.5, hz: 392.0, cents: -3 },
      { swara: "Ga", octave: 0, time: 17.2, hz: 349.2, cents: 2 },
      { swara: "Re", octave: 0, time: 18.0, hz: 311.1, cents: -1 },
      { swara: "Sa", octave: 0, time: 18.8, hz: 277.2, cents: 0 },
      { swara: "Ni", octave: -1, time: 19.5, hz: 261.6, cents: -2 },
      { swara: "Sa", octave: 0, time: 20.2, hz: 277.2, cents: 1 },
    ],
  },
  {
    id: "bhairavi",
    title: "Raag Bhairavi — Bandish Line",
    subtitle: "Bhairavi · Bhairavi Thaat · Sa = D",
    tonic: "D",
    notes: [
      { swara: "Sa", octave: 0, time: 0.5, hz: 293.7, cents: 0 },
      { swara: "re", octave: 0, time: 1.3, hz: 311.1, cents: -3 },
      { swara: "ga", octave: 0, time: 2.1, hz: 349.2, cents: 2 },
      { swara: "Ma", octave: 0, time: 2.9, hz: 392.0, cents: 0 },
      { swara: "Pa", octave: 0, time: 3.7, hz: 440.0, cents: -1 },
      { swara: "dha", octave: 0, time: 4.5, hz: 466.1, cents: 3 },
      { swara: "ni", octave: 0, time: 5.3, hz: 523.2, cents: -2 },
      { swara: "Sa", octave: 1, time: 6.1, hz: 587.3, cents: 0 },
    ],
  },
  {
    id: "sitar",
    title: "Acoustic Sitar — Teen Taal Gat",
    subtitle: "Bhimpalasi · Kafi Thaat · Sa = C",
    tonic: "C",
    notes: [
      { swara: "ni", octave: -1, time: 0.3, hz: 233.1, cents: -2 },
      { swara: "Sa", octave: 0, time: 0.9, hz: 261.6, cents: 0 },
      { swara: "ga", octave: 0, time: 1.5, hz: 311.1, cents: 3 },
      { swara: "Ma", octave: 0, time: 2.1, hz: 349.2, cents: -1 },
      { swara: "Pa", octave: 0, time: 2.7, hz: 392.0, cents: 0 },
      { swara: "ga", octave: 0, time: 3.3, hz: 311.1, cents: -2 },
      { swara: "Ma", octave: 0, time: 3.9, hz: 349.2, cents: 1 },
      { swara: "Re", octave: 0, time: 4.5, hz: 293.7, cents: 0 },
    ],
  },
];

function formatSwara(note, script) {
  const raw = note.swara || "Sa";
  const clean = raw.replace(/[.']/g, "");
  const key = raw === "Ma'" ? "Ma'" : clean;
  if (script === "devanagari") {
    return DEVANAGARI_MAP[key] || key;
  }
  return key;
}

function formatTimeMMSS(sec) {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function App() {
  const [sourceMode, setSourceMode] = useState("tab"); // tab | mic | upload
  const [script, setScript] = useState("roman"); // roman | devanagari
  const [sheetView, setSheetView] = useState("phrase"); // phrase | teentaal | keherwa | dadra
  const [tonic, setTonic] = useState("C#");
  const [autoDetectSa, setAutoDetectSa] = useState(true);
  const [leadIsolation, setLeadIsolation] = useState(true);
  const [smoothingMs, setSmoothingMs] = useState(120);

  const [songTitle, setSongTitle] = useState("Raag Yaman — Alaap Phrase");
  const [subtitleMeta, setSubtitleMeta] = useState("Likely Raga: Yaman · Kalyan Thaat");
  const [notes, setNotes] = useState(DEMO_TRACKS[0].notes);
  const [selectedIdx, setSelectedIdx] = useState(2);

  const [status, setStatus] = useState("Ready"); // Ready | Listening | Analyzing | Error
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const fileInputRef = useRef(null);
  const audioCtxRef = useRef(null);
  const playTimerRef = useRef(null);

  useEffect(() => {
    if (status !== "Analyzing") {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => {
    return () => {
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
    };
  }, []);

  const activeNote = notes[selectedIdx] || notes[0] || { swara: "Ga", hz: 348.8, cents: -2, octave: 0 };
  const hasRealTimestamps = useMemo(() => notes.some((n) => (n.time || 0) > 0), [notes]);

  function stopPlayback() {
    if (playTimerRef.current) {
      clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
  }

  function playSingleTone(hz, durationSec = 0.35) {
    if (!hz || hz <= 0) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = audioCtxRef.current || new AudioCtx();
    audioCtxRef.current = ctx;
    if (ctx.state === "suspended") ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(hz, ctx.currentTime);

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec + 0.02);
  }

  function handleSelectNote(idx, note) {
    setSelectedIdx(idx);
    if (note?.hz > 0) {
      playSingleTone(note.hz, 0.32);
    }
  }

  function handlePlayNotes() {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (!notes.length) return;

    setIsPlaying(true);
    let i = 0;

    const step = () => {
      if (i >= notes.length) {
        stopPlayback();
        return;
      }
      const n = notes[i];
      setSelectedIdx(i);
      playSingleTone(n.hz, 0.36);
      i += 1;
      playTimerRef.current = setTimeout(step, 420);
    };

    step();
  }

  const phraseRows = useMemo(() => {
    if (!notes.length) return [];
    const rows = [];
    let current = [];
    let startIdx = 0;

    notes.forEach((n, i) => {
      const prev = notes[i - 1];
      const gapBreak = hasRealTimestamps && prev && n.time - prev.time > 1.2;
      const lenBreak = current.length >= 8;

      if (current.length && (gapBreak || lenBreak)) {
        rows.push({ startIdx, time: current[0]?.time ?? 0, items: current });
        current = [];
        startIdx = i;
      }
      current.push(n);
    });
    if (current.length) {
      rows.push({ startIdx, time: current[0]?.time ?? 0, items: current });
    }
    return rows;
  }, [notes, hasRealTimestamps]);

  const taalCycles = useMemo(() => {
    const cfg = TAAL_CONFIG[sheetView];
    if (!cfg || !notes.length) return [];
    const cycles = [];
    for (let i = 0; i < notes.length; i += cfg.beats) {
      const slice = notes.slice(i, i + cfg.beats);
      let cursor = 0;
      const vibhags = cfg.vibhags.map((size, vIdx) => {
        const items = slice.slice(cursor, cursor + size);
        const vStart = i + cursor;
        cursor += size;
        return { marker: cfg.markers[vIdx], size, startIdx: vStart, items };
      });
      cycles.push({ cycleNum: cycles.length + 1, vibhags });
    }
    return cycles;
  }, [notes, sheetView]);

  const contourPath = useMemo(() => {
    if (!notes.length) return "";
    const width = 760;
    const height = 190;
    const padX = 16;
    const padY = 16;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const pts = notes.map((n, i) => {
      const raw = n.swara || "Sa";
      const clean = raw.replace(/[.']/g, "");
      const key = raw === "Ma'" ? "Ma'" : clean;
      const idx = Math.max(0, SWARA_INDEX.indexOf(key));
      const x = padX + (notes.length === 1 ? usableW / 2 : (i / (notes.length - 1)) * usableW);
      const y = padY + usableH - (idx / 11) * usableH;
      return { x, y };
    });

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const midX = (prev.x + curr.x) / 2;
      d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return { d, pts };
  }, [notes]);

  async function processAudioBlob(blob, title = "Captured Recording") {
    stopPlayback();
    setErrorMsg("");
    setStatus("Analyzing");
    try {
      const result = await analyzeAudio(blob, tonic, leadIsolation, smoothingMs / 1000, autoDetectSa);
      const effectiveTonic = autoDetectSa ? (result.sa_tonic || tonic) : tonic;
      if (autoDetectSa && result.sa_tonic) {
        setTonic(result.sa_tonic);
      }
      const detected = (result.notes || []).map((n) => ({
        swara: n.swara || n.note || "Sa",
        time: n.startTime ?? n.time ?? 0,
        hz: n.avgHz ?? n.hz ?? 0,
        cents: n.cents ?? 0,
        octave: n.octave ?? 0,
      }));
      setNotes(detected);
      setSelectedIdx(0);
      setSongTitle(title);
      setSubtitleMeta(
        autoDetectSa
          ? `Detected Tonic: ${effectiveTonic} · ${detected.length} Swaras`
          : `Manual Tonic: ${effectiveTonic} · ${detected.length} Swaras`
      );
      setStatus("Ready");
    } catch (err) {
      console.error(err);
      setStatus("Error");
      setErrorMsg(err.message || "Audio analysis failed. Check Cloud Run logs.");
    }
  }

  async function startCapture() {
    stopPlayback();
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (sourceMode === "upload") {
      fileInputRef.current?.click();
      return;
    }

    try {
      let stream;
      if (sourceMode === "tab") {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        setErrorMsg("No audio track captured. Make sure 'Share tab audio' is checked.");
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const audioStream = new MediaStream(audioTracks);
      const recorder = new MediaRecorder(audioStream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        await processAudioBlob(blob, sourceMode === "tab" ? "Browser Tab Capture" : "Live Mic Capture");
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setStatus("Listening");
    } catch (err) {
      console.error(err);
      setStatus("Ready");
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processAudioBlob(file, file.name.replace(/\.[^/.]+$/, ""));
    e.target.value = "";
  }

  async function handleDownloadPdf() {
    if (!notes.length) {
      setErrorMsg("No swaras to export yet. Capture audio or load a demo track first.");
      return;
    }
    setErrorMsg("");
    setIsExportingPdf(true);
    try {
      await exportPdf(notes, songTitle, tonic, script);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || "PDF export failed. Check Cloud Run logs.");
    } finally {
      setIsExportingPdf(false);
    }
  }

  function handleCopy() {
    const text = notes.map((n) => formatSwara(n, script)).join("  ");
    navigator.clipboard.writeText(text);
  }

  function handleLoadDemo(demo) {
    stopPlayback();
    setSongTitle(demo.title);
    setSubtitleMeta(demo.subtitle);
    setTonic(demo.tonic);
    setNotes(demo.notes);
    setSelectedIdx(Math.min(2, demo.notes.length - 1));
    setStatus("Ready");
  }

  const activePoint = contourPath?.pts?.[selectedIdx];
  const centsOffsetPct = Math.max(0, Math.min(100, 50 + (activeNote.cents || 0)));

  return (
    <div className="min-h-screen bg-[#0b0d11] text-gray-100 flex flex-col">
      {/* Top Header */}
      <header className="border-b border-[#1f2430] bg-[#0e1117]/90 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center text-[#0b0d11] font-bold text-lg shadow-lg shadow-amber-500/20">
            ılı
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight leading-none">
              SwaraLipi <span className="text-amber-400 font-medium text-base">स्वरलिपि</span>
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">Audio to Sargam Notation</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-md bg-[#161a23] border border-[#252b38] p-0.5 text-xs font-medium">
            <button
              onClick={() => setScript("roman")}
              className={`px-3 py-1 rounded ${
                script === "roman" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
              }`}
            >
              Sa Re Ga
            </button>
            <button
              onClick={() => setScript("devanagari")}
              className={`px-3 py-1 rounded ${
                script === "devanagari" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
              }`}
            >
              सा रे ग
            </button>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10241d] border border-emerald-500/30 text-emerald-400 text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {status}
          </div>

          <button
            onClick={handleDownloadPdf}
            className="px-3.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0d11] text-xs font-semibold flex items-center gap-1.5 transition"
          >
            ↓ Download PDF
          </button>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <main className="flex-1 p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-[1600px] w-full mx-auto">
        {/* Left Sidebar */}
        <aside className="lg:col-span-3 flex flex-col gap-4">
          {/* Audio Source */}
          <section className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Audio Source
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "tab", label: "Tab" },
                { id: "mic", label: "Live Mic" },
                { id: "upload", label: "Upload" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSourceMode(item.id)}
                  className={`py-2.5 rounded-lg border text-xs font-medium transition ${
                    sourceMode === item.id
                      ? "bg-[#221d12] border-amber-500/60 text-amber-400"
                      : "bg-[#181c24] border-[#252b38] text-gray-400 hover:text-gray-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="text-[11px] text-gray-400 bg-[#0f1217] border border-[#1f2430] rounded-lg p-2.5 leading-relaxed">
              {sourceMode === "tab" &&
                "Capture digital audio directly from Spotify Web or YouTube in Chrome via tab sharing."}
              {sourceMode === "mic" &&
                "Record live acoustic sitar or vocals directly through your microphone."}
              {sourceMode === "upload" &&
                "Upload an MP3, WAV, or M4A recording for automatic swara transcription."}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              onClick={startCapture}
              className={`w-full py-2.5 rounded-lg text-sm font-semibold transition ${
                isRecording
                  ? "bg-red-500 hover:bg-red-400 text-white"
                  : "bg-emerald-500 hover:bg-emerald-400 text-[#071510]"
              }`}
            >
              {isRecording ? "■ Stop & Analyze" : sourceMode === "upload" ? "↑ Choose Audio File" : "▶ Start Listening"}
            </button>
          </section>

          {/* Pitch & Engine Controls */}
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
                className={`w-9 h-5 rounded-full p-0.5 transition ${
                  autoDetectSa ? "bg-amber-500" : "bg-[#2a303d]"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    autoDetectSa ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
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
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-gray-400">Note Smoothing</span>
                <span className="text-amber-400 font-medium">{smoothingMs} ms</span>
              </div>
              <input
                type="range"
                min={20}
                max={300}
                step={10}
                value={smoothingMs}
                onChange={(e) => setSmoothingMs(Number(e.target.value))}
                className="w-full swara-slider"
              />
            </div>
          </section>

          {/* Load Demo Track */}
          <section className="bg-[#13161c] border border-[#222733] rounded-xl p-4 flex flex-col gap-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Load Demo Track
            </h2>
            {DEMO_TRACKS.map((demo) => (
              <button
                key={demo.id}
                onClick={() => handleLoadDemo(demo)}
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

        {/* Right Main Panel */}
        <section className="lg:col-span-9 flex flex-col gap-5">
          {/* Active Swara + Pitch Contour */}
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

            {/* Pitch Contour Graph */}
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
                    <path
                      d={contourPath.d}
                      fill="none"
                      stroke="#2dd4bf"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}
                  {activePoint && (
                    <circle
                      cx={activePoint.x}
                      cy={activePoint.y}
                      r="5"
                      fill="#f59e0b"
                      stroke="#0e1116"
                      strokeWidth="2"
                    />
                  )}
                </svg>
              </div>
            </div>
          </div>

          {/* Sargam Sheet: Phrase-Based + Taal Grid */}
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
                  onClick={handlePlayNotes}
                  disabled={!notes.length}
                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition flex items-center gap-1.5 ${
                    isPlaying
                      ? "bg-red-500/20 border-red-500/50 text-red-300 hover:bg-red-500/30"
                      : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                  }`}
                >
                  {isPlaying ? "■ Stop" : "▶ Play"}
                </button>
                <button
                  onClick={handleCopy}
                  className="px-3 py-1.5 rounded-md bg-[#1b202b] hover:bg-[#252c3b] border border-[#2a3140] text-xs text-gray-200"
                >
                  Copy
                </button>
                <button
                  onClick={() => {
                    stopPlayback();
                    setNotes([]);
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#1b202b] hover:bg-[#252c3b] border border-[#2a3140] text-xs text-gray-200"
                >
                  Clear
                </button>
                <button
                  onClick={handleDownloadPdf}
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
                            onClick={() => handleSelectNote(idx, n)}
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
                        <div
                          key={vIdx}
                          className="border-l-2 border-amber-500/40 pl-2.5 flex flex-col gap-1.5"
                        >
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
                          <div
                            className="grid gap-1.5"
                            style={{ gridTemplateColumns: `repeat(${v.size}, minmax(0, 1fr))` }}
                          >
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
                                  onClick={() => handleSelectNote(idx, n)}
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
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1f2430] bg-[#0e1117]/80 px-5 py-4 text-xs text-gray-400">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-semibold uppercase tracking-wider">
              Experimental
            </span>
            <span>
              Pitch detection &amp; swara transcription are under active development—results may vary on polyphonic or full-mix songs.
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span>© {new Date().getFullYear()} SwaraLipi</span>
            <span className="text-gray-600">·</span>
            <a
              href="mailto:paul.chowdhury@gmail.com"
              className="text-amber-400 hover:text-amber-300 underline underline-offset-2 transition"
            >
              paul.chowdhury@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Processing Modal Overlay */}
      {(status === "Analyzing" || isExportingPdf) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#13161c] border border-[#2a3140] rounded-2xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center text-center gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-[#252b38] border-t-amber-400 animate-spin" />
            <div>
              <h3 className="text-base font-semibold text-gray-100">
                {isExportingPdf ? "Generating PDF…" : "Transcribing Audio…"}
              </h3>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                {isExportingPdf
                  ? "Building your downloadable Sargam notation sheet."
                  : leadIsolation
                    ? "Isolating melody (HPSS) and detecting Hindustani swaras."
                    : "Detecting pitch contour and mapping Hindustani swaras."}
              </p>
            </div>
            {!isExportingPdf && (
              <div className="text-xs font-mono text-amber-400 bg-[#201c13] border border-amber-500/30 px-3 py-1 rounded-full">
                Elapsed: {elapsedSec}s
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Dialog */}
      {errorMsg && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#13161c] border border-red-500/40 rounded-2xl p-6 w-full max-w-md shadow-2xl flex flex-col gap-4">
            <div>
              <h3 className="text-base font-semibold text-red-400">Request Failed</h3>
              <p className="text-xs text-gray-300 mt-2 font-mono break-words bg-[#0f1217] border border-[#252b38] rounded-lg p-3 max-h-40 overflow-auto">
                {errorMsg}
              </p>
            </div>
            <button
              onClick={() => setErrorMsg("")}
              className="self-end px-4 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0d11] text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}