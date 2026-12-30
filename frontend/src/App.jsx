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
import ReanalyzeModal from "./components/ReanalyzeModal";
import CompareView from "./components/CompareView";
import { playSingleTone, playSequence } from "./utils/audioPlayer";

function detectCanCaptureTab() {
  if (typeof navigator === "undefined") return true;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  return Boolean(navigator.mediaDevices?.getDisplayMedia && !isMobile);
}

export default function App() {
  const canCaptureTab = useMemo(() => detectCanCaptureTab(), []);
  const [sourceMode, setSourceMode] = useState(() => (detectCanCaptureTab() ? "tab" : "mic"));
  const [script, setScript] = useState("roman");
  const [sheetView, setSheetView] = useState("phrase");
  const [tonic, setTonic] = useState("C#");
  const [autoDetectSa, setAutoDetectSa] = useState(true);
  const [raagOverride, setRaagOverride] = useState("Auto");
  const [leadIsolation, setLeadIsolation] = useState(true);
  const [isInstrumental, setIsInstrumental] = useState(false);
  const [smoothingMs, setSmoothingMs] = useState(60);
  const [autoSmoothing, setAutoSmoothing] = useState(true);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.45);
  const [smoothingSuggestion, setSmoothingSuggestion] = useState(null);

  const [lastAudioBlob, setLastAudioBlob] = useState(null);
  const [lastAudioTitle, setLastAudioTitle] = useState("");
  const [audioUrl, setAudioUrl] = useState(null);
  const [analysisHistory, setAnalysisHistory] = useState([]);
  const [isReanalyzeOpen, setIsReanalyzeOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showMobileLogs, setShowMobileLogs] = useState(false);
  const [playingRunId, setPlayingRunId] = useState(null);
  const [isPlayingOriginal, setIsPlayingOriginal] = useState(false);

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
  const origAudioRef = useRef(null);
  const rafRef = useRef(null);
  const [playbackMode, setPlaybackMode] = useState("sitar"); // "sitar" | "notes" | "original"

  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (!lastAudioBlob) {
      setAudioUrl(null);
      if (playbackMode === "original") setPlaybackMode("sitar");
      return;
    }
    const url = URL.createObjectURL(lastAudioBlob);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [lastAudioBlob]);

  useEffect(() => {
    if (!audioUrl) {
      origAudioRef.current = null;
      return;
    }
    const audio = new Audio(audioUrl);
    origAudioRef.current = audio;
    const handleEnded = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setIsPlaying(false);
      setIsPlayingOriginal(false);
    };
    audio.addEventListener("ended", handleEnded);
    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.pause();
    };
  }, [audioUrl]);

  useEffect(() => () => stopPlayback(), []);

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
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (origAudioRef.current) {
      origAudioRef.current.pause();
      origAudioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setPlayingRunId(null);
    setIsPlayingOriginal(false);
  }

  function startOriginalTraverse(startTimeSec = 0) {
    const audio = origAudioRef.current;
    if (!audio) return;
    stopPlayback();
    audio.currentTime = startTimeSec;
    setIsPlaying(true);
    setIsPlayingOriginal(true);

    const tick = () => {
      const t = audio.currentTime;
      if (notes.length > 0 && hasRealTimestamps) {
        let matchIdx = -1;
        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          const nStart = n.time || 0;
          const nEnd = nStart + (n.duration || 0.35);
          if (t >= nStart && t <= nEnd) {
            matchIdx = i;
            break;
          }
          if (t >= nStart) matchIdx = i;
        }
        if (matchIdx >= 0) {
          setSelectedIdx((prev) => (prev === matchIdx ? prev : matchIdx));
        }
      }
      if (!audio.paused && !audio.ended) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    audio.play().then(() => {
      rafRef.current = requestAnimationFrame(tick);
    }).catch((err) => {
      console.error("Original audio playback failed:", err);
      stopPlayback();
    });
  }

  function handleSelectNote(idx, note) {
    setSelectedIdx(idx);
    if (playbackMode === "original" && origAudioRef.current) {
      startOriginalTraverse(note?.time || 0);
      return;
    }
    if (note?.hz > 0) playSingleTone(audioCtxRef, note.hz, 0.45, playbackMode);
  }

  function handlePlayNotes() {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (playbackMode === "original") {
      startOriginalTraverse(0);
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

  function handlePlayOriginalInCompare() {
    if (isPlayingOriginal) {
      stopPlayback();
      return;
    }
    startOriginalTraverse(0);
  }

  function handlePlayCompareRun(run) {
    if (playingRunId === run.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    if (!run?.notes?.length) return;
    setPlayingRunId(run.id);
    setIsPlaying(true);

    stopPlayRef.current = playSequence(audioCtxRef, run.notes, {
      instrument: playbackMode === "original" ? "sitar" : playbackMode,
      stepMs: 380,
      onComplete: () => {
        stopPlayRef.current = null;
        setIsPlaying(false);
        setPlayingRunId(null);
      },
    });
  }

  function handleUseCompareRun(run) {
    stopPlayback();
    setTonic(run.tonic);
    setAutoDetectSa(run.autoDetectSa);
    setRaagOverride(run.raag);
    setSmoothingMs(run.smoothingMs);
    setAutoSmoothing(run.autoSmoothing);
    if (run.confidenceThreshold != null) setConfidenceThreshold(run.confidenceThreshold);
    setNotes(run.notes);
    setSelectedIdx(0);
    setSongTitle(run.title);
    const isManualRaag = run.raag && run.raag !== "Auto";
    const thaatText = run.detectedThaat
      ? isManualRaag
        ? ` · ${run.detectedThaat} (Locked)`
        : ` · ${run.detectedThaat} Thaat${run.thaatConfidence != null ? ` (${Math.round(run.thaatConfidence * 100)}%)` : ""}`
      : "";
    setSubtitleMeta(
      `${run.autoDetectSa ? `Detected Tonic: ${run.tonic}` : `Manual Tonic: ${run.tonic}`}${thaatText} · ${run.notes.length} Swaras`
    );
    setIsCompareOpen(false);
  }

  async function processAudioBlob(blob, title = "Captured Recording", overrides = null, isNewCapture = true) {
    stopPlayback();
    setErrorMsg("");
    setLogs([]);
    setSmoothingSuggestion(null);

    const effTonic = overrides ? overrides.tonic : tonic;
    const effAutoDetectSa = overrides ? overrides.autoDetectSa : autoDetectSa;
    const effRaag = overrides ? overrides.raag : raagOverride;
    const effSmoothingMs = overrides ? overrides.smoothingMs : smoothingMs;
    const effAutoSmoothing = overrides ? overrides.autoSmoothing : autoSmoothing;
    const effConfidence = overrides?.confidenceThreshold ?? confidenceThreshold;

    setLastAudioBlob(blob);
    setLastAudioTitle(title);

    addLog(`Start analyze: title="${title}", blob=${blob.size} bytes`);
    addLog(
      `Params: tonic=${effTonic}, autoDetectSa=${effAutoDetectSa}, raag=${effRaag}, hpss=${leadIsolation}, instrumental=${isInstrumental}, smoothingMs=${effSmoothingMs}, autoSmoothing=${effAutoSmoothing}, conf=${effConfidence}`
    );
    setStatus("Analyzing");
    try {
      const result = await analyzeAudio(
        blob,
        effTonic,
        leadIsolation,
        effSmoothingMs / 1000,
        effAutoDetectSa,
        isInstrumental,
        effAutoSmoothing,
        effRaag,
        effConfidence
      );
      const effectiveTonic = effAutoDetectSa ? result.sa_tonic || effTonic : effTonic;
      if (effAutoDetectSa && result.sa_tonic) setTonic(result.sa_tonic);

      const finalSmoothingMs =
        result.debug?.suggested_smoothing_ms && effAutoSmoothing
          ? result.debug.suggested_smoothing_ms
          : effSmoothingMs;

      if (result.debug?.suggested_smoothing_ms) {
        setSmoothingSuggestion({
          ms: result.debug.suggested_smoothing_ms,
          reason: result.debug.smoothing_reason || "",
        });
        if (effAutoSmoothing) {
          setSmoothingMs(result.debug.suggested_smoothing_ms);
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
      const isManualRaag = effRaag && effRaag !== "Auto";
      const thaatText = thaatName
        ? isManualRaag
          ? ` · ${thaatName} (Locked)`
          : ` · ${thaatName} Thaat${thaatConf != null ? ` (${Math.round(thaatConf * 100)}%)` : ""}`
        : "";

      const runSnapshot = {
        id: Date.now(),
        title,
        tonic: effectiveTonic,
        autoDetectSa: effAutoDetectSa,
        raag: effRaag,
        detectedThaat: thaatName || "Chromatic",
        thaatConfidence: thaatConf,
        smoothingMs: finalSmoothingMs,
        autoSmoothing: effAutoSmoothing,
        confidenceThreshold: effConfidence,
        notes: detected,
      };
      setAnalysisHistory((prev) => (isNewCapture ? [runSnapshot] : [runSnapshot, ...prev].slice(0, 3)));

      setNotes(detected);
      setSelectedIdx(0);
      setSongTitle(title);
      setSubtitleMeta(
        `${effAutoDetectSa ? `Detected Tonic: ${effectiveTonic}` : `Manual Tonic: ${effectiveTonic}`}${thaatText} · ${detected.length} Swaras`
      );
      setStatus("Ready");
    } catch (err) {
      console.error(err);
      addLog(`ERROR: ${err.message || err}`);
      setStatus("Error");
      setErrorMsg(err.message || "Audio analysis failed. Check Cloud Run logs.");
    }
  }

  async function handleConfirmReanalyze(draft) {
    setIsReanalyzeOpen(false);
    if (!lastAudioBlob) return;
    setTonic(draft.tonic);
    setAutoDetectSa(draft.autoDetectSa);
    setRaagOverride(draft.raag);
    setSmoothingMs(draft.smoothingMs);
    setAutoSmoothing(draft.autoSmoothing);
    setConfidenceThreshold(draft.confidenceThreshold);
    await processAudioBlob(lastAudioBlob, lastAudioTitle || "Captured Recording", draft, false);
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
          : await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              },
            });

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
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        await processAudioBlob(blob, sourceMode === "tab" ? "Browser Tab Capture" : "Live Mic Capture", null, true);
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
    await processAudioBlob(file, file.name.replace(/\.[^/.]+$/, ""), null, true);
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
    setLastAudioBlob(null);
    setLastAudioTitle("");
    setAnalysisHistory([]);
    setIsCompareOpen(false);
    setIsSettingsOpen(false);
    setStatus("Ready");
  }

  const sidebarProps = {
    sourceMode,
    setSourceMode,
    canCaptureTab,
    isRecording,
    onStartCapture: startCapture,
    fileInputRef,
    onFileChange: handleFileChange,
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
    onLoadDemo: handleLoadDemo,
  };

  return (
    <div className="min-h-screen bg-[#0b0d11] text-gray-100 flex flex-col">
      <Header
        script={script}
        setScript={setScript}
        status={status}
        onDownloadPdf={handleDownloadPdf}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex-1 p-3.5 pb-24 lg:p-5 lg:pb-5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-5 max-w-[1600px] w-full mx-auto">
        {/* Desktop Sidebar */}
        <div className="hidden lg:contents">
          <Sidebar {...sidebarProps} />
        </div>

        <section className="lg:col-span-9 flex flex-col gap-3.5 lg:gap-5">
          <ActiveSwaraCard
            activeNote={activeNote}
            script={script}
            isPlaying={isPlaying}
            isRecording={isRecording}
            contourPath={contourPath}
            selectedIdx={selectedIdx}
          />
          {isCompareOpen && analysisHistory.length >= 2 ? (
            <CompareView
              history={analysisHistory}
              script={script}
              onUseRun={handleUseCompareRun}
              onPlayRun={handlePlayCompareRun}
              playingRunId={playingRunId}
              hasAudio={Boolean(lastAudioBlob)}
              onPlayOriginal={handlePlayOriginalInCompare}
              isPlayingOriginal={isPlayingOriginal}
              onClose={() => {
                stopPlayback();
                setIsCompareOpen(false);
              }}
            />
          ) : (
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
              setPlaybackMode={(mode) => {
                stopPlayback();
                setPlaybackMode(mode);
              }}
              hasAudio={Boolean(lastAudioBlob)}
              onOpenReanalyze={() => setIsReanalyzeOpen(true)}
              compareCount={analysisHistory.length}
              onOpenCompare={() => {
                stopPlayback();
                setIsCompareOpen(true);
              }}
            />
          )}
        </section>
      </main>

      {/* Logs: always visible on desktop, opt-in via Settings drawer on mobile */}
      <div className={showMobileLogs ? "block pb-20 lg:pb-0" : "hidden lg:block"}>
        <LogPanel logs={logs} onClear={() => setLogs([])} />
      </div>

      <div className="hidden lg:block">
        <Footer />
      </div>

      {/* Fixed Mobile Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0e1117]/95 backdrop-blur border-t border-[#1f2430] px-3 py-2.5 flex items-center gap-2">
        {isRecording ? (
          <button
            type="button"
            onClick={startCapture}
            className="w-full py-2.5 rounded-lg bg-red-500 hover:bg-red-400 text-white text-sm font-semibold transition"
          >
            ■ Stop &amp; Analyze
          </button>
        ) : (
          <>
            <div className="flex rounded-lg bg-[#161a23] border border-[#252b38] p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setSourceMode("mic")}
                className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                  sourceMode === "mic" ? "bg-[#221d12] text-amber-400" : "text-gray-400"
                }`}
              >
                Mic
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("upload")}
                className={`px-2.5 py-1.5 rounded-md font-medium transition ${
                  sourceMode === "upload" ? "bg-[#221d12] text-amber-400" : "text-gray-400"
                }`}
              >
                Upload
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsInstrumental((v) => !v)}
              className={`px-2.5 py-2 rounded-lg border text-xs font-semibold shrink-0 transition ${
                isInstrumental
                  ? "bg-amber-500/20 border-amber-500 text-amber-300"
                  : "bg-[#161a23] border-[#252b38] text-gray-400"
              }`}
            >
              Inst
            </button>

            <button
              type="button"
              onClick={startCapture}
              className="flex-1 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071510] text-sm font-semibold transition"
            >
              {sourceMode === "upload" ? "↑ Choose File" : "● Listen"}
            </button>
          </>
        )}
      </div>

      {/* Mobile Slide-Up Settings Drawer */}
      {isSettingsOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm">
          <div className="max-h-[85vh] bg-[#0e1117] border-t border-[#222733] rounded-t-2xl flex flex-col overflow-hidden">
            <div className="pt-2.5 pb-2 px-4 border-b border-[#1f2430] flex flex-col gap-1.5">
              <div className="w-10 h-1 rounded-full bg-[#2a303d] mx-auto" />
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-100">Settings &amp; Demo Tracks</h2>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="w-7 h-7 rounded-md bg-[#181c24] border border-[#252b38] text-gray-300 text-xs flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-3.5 flex flex-col gap-3">
              <Sidebar {...sidebarProps} />
              <button
                type="button"
                onClick={() => {
                  setShowMobileLogs((v) => !v);
                  setIsSettingsOpen(false);
                }}
                className="w-full py-2.5 rounded-lg bg-[#161a23] border border-[#252b38] text-xs text-gray-300 font-medium"
              >
                {showMobileLogs ? "Hide Debug Logs" : "View Debug Logs"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ReanalyzeModal
        isOpen={isReanalyzeOpen}
        onClose={() => setIsReanalyzeOpen(false)}
        onAnalyze={handleConfirmReanalyze}
        audioTitle={lastAudioTitle}
        initialTonic={tonic}
        initialAutoDetectSa={autoDetectSa}
        initialRaag={raagOverride}
        initialSmoothingMs={smoothingMs}
        initialAutoSmoothing={autoSmoothing}
        initialConfidenceThreshold={confidenceThreshold}
        smoothingSuggestion={smoothingSuggestion}
      />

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
