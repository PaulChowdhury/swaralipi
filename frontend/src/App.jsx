import React, { useState, useRef, useMemo, useEffect } from "react";
import { analyzeAudio, exportPdf } from "./utils/api";
import { DEMO_TRACKS } from "./constants/music";
import { formatSwara, buildPhraseRows, buildTaalCycles, buildContourPath } from "./utils/notation";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import ActiveSwaraCard from "./components/ActiveSwaraCard";
import SargamSheet from "./components/SargamSheet";
import Footer from "./components/Footer";
import Modals from "./components/Modals";
import LogPanel from "./components/LogPanel";
import AnalyzeProgressModal from "./components/AnalyzeProgressModal";
import { playSingleTone, playSequence } from "./utils/audioPlayer";

export default function App() {
  const [sourceMode, setSourceMode] = useState("tab");
  const [script, setScript] = useState("roman");
  const [sheetView, setSheetView] = useState("phrase");
  const [tonic, setTonic] = useState("C#");
  const [autoDetectSa, setAutoDetectSa] = useState(true);
  const [raagOverride, setRaagOverride] = useState("Auto");
  const [leadIsolation, setLeadIsolation] = useState(true);
  const [isInstrumental, setIsInstrumental] = useState(false);
  const [smoothingMs, setSmoothingMs] = useState(60);
  const [autoSmoothing, setAutoSmoothing] = useState(true);
  const [smoothingSuggestion, setSmoothingSuggestion] = useState(null);

  const [songTitle, setSongTitle] = useState(DEMO_TRACKS[0].title);
  const [subtitleMeta, setSubtitleMeta] = useState("Likely Raga: Yaman · Kalyan Thaat");
  const [notes, setNotes] = useState(DEMO_TRACKS[0].notes);
  const [selectedIdx, setSelectedIdx] = useState(2);

  const [status, setStatus] = useState("Ready");
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const fileInputRef = useRef(null);
  const audioCtxRef = useRef(null);
  const stopPlayRef = useRef(null);
  const playTimerRef = useRef(null);
  const [playbackMode, setPlaybackMode] = useState("sitar"); // "sitar" | "violin"

  const [logs, setLogs] = useState([]);

  useEffect(() => () => stopPlayRef.current?.(), []);

  function addLog(msg) {
    const ts = new Date().toLocaleTimeString([], { hour12: false });
    setLogs((prev) => [...prev, `[${ts}] ${msg}`]);
  }

  useEffect(() => {
    if (status !== "Analyzing") {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => () => playTimerRef.current && clearTimeout(playTimerRef.current), []);

  const activeNote = notes[selectedIdx] || notes[0] || { swara: "Ga", hz: 348.8, cents: -2, octave: 0 };
  const hasRealTimestamps = useMemo(() => notes.some((n) => (n.time || 0) > 0), [notes]);
  const phraseRows = useMemo(() => buildPhraseRows(notes, hasRealTimestamps), [notes, hasRealTimestamps]);
  const taalCycles = useMemo(() => buildTaalCycles(notes, sheetView), [notes, sheetView]);
  const contourPath = useMemo(() => buildContourPath(notes), [notes]);

  function stopPlayback() {
    if (playTimerRef.current) {
      clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (stopPlayRef.current) {
      stopPlayRef.current();
      stopPlayRef.current = null;
    }
    setIsPlaying(false);
  }

  function handleSelectNote(idx, note) {
    setSelectedIdx(idx);
    if (note?.hz > 0) playSingleTone(audioCtxRef, note.hz, 0.45, playbackMode);
  }

  function handlePlayNotes() {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (!notes.length) return;
    setIsPlaying(true);

    stopPlayRef.current = playSequence(audioCtxRef, notes, {
      instrument: playbackMode,
      stepMs: 380,
      onNoteIndex: (idx) => setSelectedIdx(idx),
      onComplete: () => {
        stopPlayRef.current = null;
        setIsPlaying(false);
      },
    });
  }

  async function processAudioBlob(blob, title = "Captured Recording") {
    stopPlayback();
    setErrorMsg("");
    setLogs([]); // <-- fresh logs for each run
    setSmoothingSuggestion(null);
    addLog(`Start analyze: title="${title}", blob=${blob.size} bytes`);
    addLog(
      `Params: tonic=${tonic}, autoDetectSa=${autoDetectSa}, raag=${raagOverride}, hpss=${leadIsolation}, instrumental=${isInstrumental}, smoothingMs=${smoothingMs}, autoSmoothing=${autoSmoothing}`
    );
    setStatus("Analyzing");
    try {
      const result = await analyzeAudio(
        blob,
        tonic,
        leadIsolation,
        smoothingMs / 1000,
        autoDetectSa,
        isInstrumental,
        autoSmoothing,
        raagOverride
      );
      const effectiveTonic = autoDetectSa ? result.sa_tonic || tonic : tonic;
      if (autoDetectSa && result.sa_tonic) setTonic(result.sa_tonic);

      if (result.debug?.suggested_smoothing_ms) {
        const suggested = result.debug.suggested_smoothing_ms;
        setSmoothingSuggestion({
          ms: suggested,
          reason: result.debug.smoothing_reason || "",
        });
        if (autoSmoothing) {
          setSmoothingMs(suggested);
        }
      }

      const detected = (result.notes || []).map((n) => ({
        swara: n.swara || n.note || "Sa",
        time: n.startTime ?? n.time ?? 0,
        duration: n.duration ?? 0.35,
        hz: n.avgHz ?? n.hz ?? 0,
        cents: n.cents ?? 0,
        octave: n.octave ?? 0,
      }));

      addLog(`Backend returned sa_tonic=${result.sa_tonic}, notes=${detected.length}`);
      addLog(`Backend debug: ${JSON.stringify(result.debug ?? null)} (keys: ${Object.keys(result).join(", ")})`);

      if (detected.length > 0) {
        const hzVals = detected.map((n) => n.hz).filter((h) => h > 0).sort((a, b) => a - b);
        const minHz = hzVals[0]?.toFixed(1);
        const maxHz = hzVals[hzVals.length - 1]?.toFixed(1);
        const medHz = hzVals[Math.floor(hzVals.length / 2)]?.toFixed(1);
        const octs = [...new Set(detected.map((n) => n.octave))].sort().join(", ");
        addLog(`Pitch stats: min=${minHz} Hz, median=${medHz} Hz, max=${maxHz} Hz, octaves=[${octs}]`);
      }

      const thaatName = result.debug?.detected_thaat;
      const thaatConf = result.debug?.thaat_confidence;
      const isManualRaag = raagOverride && raagOverride !== "Auto";
      const thaatText = thaatName
        ? isManualRaag
          ? ` · ${thaatName} (Locked)`
          : ` · ${thaatName} Thaat${thaatConf != null ? ` (${Math.round(thaatConf * 100)}%)` : ""}`
        : "";

      setNotes(detected);
      setSelectedIdx(0);
      setSongTitle(title);
      setSubtitleMeta(
        `${autoDetectSa ? `Detected Tonic: ${effectiveTonic}` : `Manual Tonic: ${effectiveTonic}`}${thaatText} · ${detected.length} Swaras`
      );
      setStatus("Ready");
    } catch (err) {
      console.error(err);
      addLog(`ERROR: ${err.message || err}`);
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
      const stream =
        sourceMode === "tab"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : await navigator.mediaDevices.getUserMedia({ audio: true });

      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        setErrorMsg("No audio track captured. Make sure 'Share tab audio' is checked.");
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const recorder = new MediaRecorder(new MediaStream(audioTracks));
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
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

  function handleLoadDemo(demo) {
    stopPlayback();
    setSongTitle(demo.title);
    setSubtitleMeta(demo.subtitle);
    setTonic(demo.tonic);
    setNotes(demo.notes);
    setSelectedIdx(Math.min(2, demo.notes.length - 1));
    setSmoothingSuggestion(null);
    setStatus("Ready");
  }

  return (
    <div className="min-h-screen bg-[#0b0d11] text-gray-100 flex flex-col">
      <Header script={script} setScript={setScript} status={status} onDownloadPdf={handleDownloadPdf} />

      <main className="flex-1 p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-[1600px] w-full mx-auto">
        <Sidebar
          sourceMode={sourceMode}
          setSourceMode={setSourceMode}
          isRecording={isRecording}
          onStartCapture={startCapture}
          fileInputRef={fileInputRef}
          onFileChange={handleFileChange}
          tonic={tonic}
          setTonic={setTonic}
          autoDetectSa={autoDetectSa}
          setAutoDetectSa={setAutoDetectSa}
          raagOverride={raagOverride}
          setRaagOverride={setRaagOverride}
          leadIsolation={leadIsolation}
          setLeadIsolation={setLeadIsolation}
          isInstrumental={isInstrumental}
          setIsInstrumental={setIsInstrumental}
          smoothingMs={smoothingMs}
          setSmoothingMs={setSmoothingMs}
          autoSmoothing={autoSmoothing}
          setAutoSmoothing={setAutoSmoothing}
          smoothingSuggestion={smoothingSuggestion}
          songTitle={songTitle}
          onLoadDemo={handleLoadDemo}
        />

        <section className="lg:col-span-9 flex flex-col gap-5">
          <ActiveSwaraCard
            activeNote={activeNote}
            script={script}
            isPlaying={isPlaying}
            isRecording={isRecording}
            contourPath={contourPath}
            selectedIdx={selectedIdx}
          />
          <SargamSheet
            songTitle={songTitle}
            subtitleMeta={subtitleMeta}
            sheetView={sheetView}
            setSheetView={setSheetView}
            notes={notes}
            phraseRows={phraseRows}
            taalCycles={taalCycles}
            hasRealTimestamps={hasRealTimestamps}
            selectedIdx={selectedIdx}
            script={script}
            isPlaying={isPlaying}
            onPlayNotes={handlePlayNotes}
            onCopy={() => navigator.clipboard.writeText(notes.map((n) => formatSwara(n, script)).join("  "))}
            onClear={() => {
              stopPlayback();
              setNotes([]);
            }}
            onDownloadPdf={handleDownloadPdf}
            onSelectNote={handleSelectNote}
            playbackMode={playbackMode}
            setPlaybackMode={setPlaybackMode}
          />
        </section>
      </main>
      <LogPanel logs={logs} onClear={() => setLogs([])} />
      <Footer />

      <AnalyzeProgressModal isOpen={status === "Analyzing"} />

      <Modals
        status={status === "Analyzing" ? "Ready" : status}
        isExportingPdf={isExportingPdf}
        leadIsolation={leadIsolation}
        elapsedSec={elapsedSec}
        errorMsg={errorMsg}
        onCloseError={() => setErrorMsg("")}
      />
    </div>
  );
}
