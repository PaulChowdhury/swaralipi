import Soundfont from "soundfont-player";

let sitarPromise = null;
let cachedSitar = null;

function getAudioCtx(audioCtxRef) {
  if (!audioCtxRef.current) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtxRef.current = new AudioCtx();
  }
  const ctx = audioCtxRef.current;
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function hzToMidi(hz) {
  return Math.round(69 + 12 * Math.log2(hz / 440));
}

async function loadSitar(ctx) {
  if (cachedSitar) return cachedSitar;
  if (!sitarPromise) {
    sitarPromise = Soundfont.instrument(ctx, "sitar", {
      soundfont: "MusyngKite",
      format: "mp3",
    }).then((inst) => {
      cachedSitar = inst;
      return inst;
    });
  }
  return sitarPromise;
}

function playReferenceTone(ctx, hz, startTime, durationSec = 0.35) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(0.25, startTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
  return osc;
}

export async function playSingleTone(audioCtxRef, hz, durationSec = 0.85, instrument = "sitar") {
  if (!hz || hz <= 0) return;
  const ctx = getAudioCtx(audioCtxRef);
  if (!ctx) return;

  if (instrument === "notes") {
    playReferenceTone(ctx, hz, ctx.currentTime, Math.min(durationSec, 0.45));
    return;
  }

  const sitar = await loadSitar(ctx);
  const midi = hzToMidi(hz);
  sitar.play(midi, ctx.currentTime, { duration: Math.max(0.4, durationSec), gain: 1.4 });
}

export function playSequence(
  audioCtxRef,
  notes,
  {
    instrument = "sitar", // "sitar" | "notes"
    stepMs = 420,
    onNoteIndex,
    onComplete,
  } = {}
) {
  if (!notes?.length) return () => {};
  const ctx = getAudioCtx(audioCtxRef);
  if (!ctx) return () => {};

  let cancelled = false;
  const timers = [];
  const activeNodes = [];

  if (instrument === "notes") {
    const stepSec = stepMs / 1000;
    const now = ctx.currentTime + 0.03;

    notes.forEach((note, idx) => {
      if (note.hz > 0) {
        const osc = playReferenceTone(ctx, note.hz, now + idx * stepSec, stepSec * 0.85);
        activeNodes.push(osc);
      }
      timers.push(setTimeout(() => onNoteIndex?.(idx), idx * stepMs));
    });

    timers.push(setTimeout(() => onComplete?.(), notes.length * stepMs + 60));

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      activeNodes.forEach((node) => {
        try {
          node.stop();
        } catch (_) {}
      });
    };
  }

  (async () => {
    const sitar = await loadSitar(ctx);
    if (cancelled) return;

    const now = ctx.currentTime + 0.05;
    const useRealTiming = notes.some((n) => (n.time ?? n.startTime ?? 0) > 0);
    const schedule = [];
    let cursor = 0;

    notes.forEach((note, idx) => {
      const rawDur = useRealTiming ? Number(note.duration ?? 0.42) : stepMs / 1000;
      const noteDur = Math.max(0.24, Math.min(rawDur, 1.8));

      if (idx > 0 && useRealTiming) {
        const prev = notes[idx - 1];
        const prevEnd = (prev.time ?? prev.startTime ?? 0) + Number(prev.duration ?? 0.42);
        const currStart = note.time ?? note.startTime ?? prevEnd;
        const realGap = Math.max(0, currStart - prevEnd);
        cursor += Math.min(realGap, 0.35);
      }

      schedule.push({ note, idx, start: cursor, dur: noteDur });
      cursor += noteDur;
    });

    schedule.forEach(({ note, idx, start, dur }) => {
      if (note.hz > 0) {
        const midi = hzToMidi(note.hz);
        const node = sitar.play(midi, now + start, {
          duration: Math.max(dur + 0.35, 0.6),
          gain: 1.4,
        });
        if (node) activeNodes.push(node);
      }
      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    timers.push(setTimeout(() => onComplete?.(), cursor * 1000 + 400));
  })();

  return () => {
    cancelled = true;
    timers.forEach(clearTimeout);
    activeNodes.forEach((node) => {
      try {
        node.stop();
      } catch (_) {}
    });
  };
}

export const playContourGlide = playSequence;
