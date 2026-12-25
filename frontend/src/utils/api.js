const API_BASE = import.meta.env.VITE_API_URL || "";

export async function analyzeAudio(audioBlob, tonic = "C#", filterDrums = true) {
  const formData = new FormData();
  formData.append("file", audioBlob, audioBlob.name || "capture.webm");
  formData.append("tonic", tonic);
  formData.append("filter_drums", String(filterDrums));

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

export async function exportPdf(notes, title = "SwaraLipi Transcription", tonic = "C#", script = "roman") {
  // Backend expects an array of strings, not objects
  const noteStrings = notes.map((n) => (typeof n === "string" ? n : n.swara || ""));

  const res = await fetch(`${API_BASE}/api/export-pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      tonic,
      script,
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
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "swaralipi"}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}