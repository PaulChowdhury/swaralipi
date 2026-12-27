import { DEVANAGARI_MAP, SWARA_INDEX, TAAL_CONFIG } from "../constants/music";

export function formatSwara(note, script) {
  const raw = note.swara || "Sa";
  const clean = raw.replace(/[.']/g, "");
  const key = raw === "Ma'" ? "Ma'" : clean;
  if (script === "devanagari") {
    return DEVANAGARI_MAP[key] || key;
  }
  return key;
}

export function formatTimeMMSS(sec) {
  const total = Math.max(0, Math.floor(sec || 0));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function buildPhraseRows(notes, hasRealTimestamps) {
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
}

export function buildTaalCycles(notes, sheetView) {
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
}

export function buildContourPath(notes) {
  if (!notes.length) return null;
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
}