const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function analyzeAudioBlob(blob, filename, saTonic, useHpss = false) {
  const formData = new FormData();
  formData.append("file", blob, filename);
  formData.append("sa_tonic", saTonic);
  formData.append("use_hpss", String(useHpss));

  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Analyze failed: ${res.status}`);
  }
  return res.json();
}

export async function exportSargamPdf(songTitle, saTonic, notes) {
  const res = await fetch(`${API_BASE}/api/export-pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      song_title: songTitle,
      sa_tonic: saTonic,
      notes,
    }),
  });

  if (!res.ok) {
    throw new Error(`PDF export failed: ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${songTitle || "sargam"}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
