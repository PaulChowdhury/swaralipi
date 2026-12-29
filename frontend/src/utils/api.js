const API_BASE = import.meta.env.VITE_API_URL || "";

export async function analyzeAudio(
  audioBlob,
  saTonic = "C#",
  useHpss = true,
  minNoteDuration = 0.06,
  autoDetectSa = true,
  isInstrumental = false,
  autoSmoothing = true,
  raagOverride = "Auto",
  confidenceThreshold = 0.45
) {
  const formData = new FormData();
  formData.append("file", audioBlob, "capture.webm");
  formData.append("sa_tonic", saTonic);
  formData.append("use_hpss", String(useHpss));
  formData.append("min_note_duration", String(minNoteDuration));
  formData.append("auto_detect_sa", String(autoDetectSa));
  formData.append("is_instrumental", String(isInstrumental));
  formData.append("auto_smoothing", String(autoSmoothing));
  formData.append("raag_override", raagOverride);
  formData.append("confidence_threshold", String(confidenceThreshold));

  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Analyze failed (${res.status}): ${errText}`);
  }

  return res.json();
}

export async function exportPdf(notes, songTitle = "SwaraLipi Transcription", saTonic = "C#") {
  const noteStrings = notes.map((n) => (typeof n === "string" ? n : n.swara || ""));

  const res = await fetch(`${API_BASE}/api/export-pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      song_title: songTitle,
      sa_tonic: saTonic,
      notes: noteStrings,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`PDF export failed (${res.status}): ${errText}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${songTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "swaralipi"}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
