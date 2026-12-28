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

function playReferenceTone(ctx, hz, startTime, durationSec = 0.35, gainLevel = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, startTime);

  const safeDur = Math.max(0.08, durationSec);
  const attack = Math.min(0.02, safeDur * 0.25);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(gainLevel, startTime + attack);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + safeDur);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + safeDur + 0.02);
  return osc;
}

function buildSchedule(notes, stepMs) {
  const useRealTiming = notes.some((n) => (n.time ?? n.startTime ?? 0) > 0);
  if (!useRealTiming) {
    const stepSec = stepMs / 1000;
    return {
      items: notes.map((note, idx) => ({
        note,
        idx,
        start: idx * stepSec,
        dur: stepSec * 0.9,
      })),
      totalSec: notes.length * stepSec,
    };
  }

  // Anchor directly to real timestamps, capping only huge silent gaps
  const firstStart = Number(notes[0].time ?? notes[0].startTime ?? 0);
  const items = [];
  let cursor = 0;

  notes.forEach((note, idx) => {
    const noteStart = Number(note.time ?? note.startTime ?? firstStart);
    const rawDur = Number(note.duration ?? 0.25);
    const noteDur = Math.max(0.08, Math.min(rawDur, 2.0));

    if (idx === 0) {
      cursor = 0;
    } else {
      const prev = notes[idx - 1];
      const prevStart = Number(prev.time ?? prev.startTime ?? firstStart);
      const prevDur = Math.max(0.08, Math.min(Number(prev.duration ?? 0.25), 2.0));
      const realDelta = noteStart - prevStart;
      const realGap = Math.max(0, noteStart - (prevStart + prevDur));

      // Keep real spacing between notes, but trim awkward dead-air gaps > 0.35s
      if (realGap > 0.35) {
        cursor = items[idx - 1].start + items[idx - 1].dur + 0.25;
      } else {
        cursor = items[idx - 1].start + Math.max(0.08, realDelta);
      }
    }

    items.push({ note, idx, start: cursor, dur: noteDur });
  });

  const last = items[items.length - 1];
  return {
    items,
    totalSec: last.start + last.dur,
  };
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
  sitar.play(midi, ctx.currentTime, {
    duration: Math.max(0.45, durationSec),
    gain: 1.35,
    release: 0.4,
  });
}

export function playSequence(
  audioCtxRef,
  notes,
  {
    instrument = "sitar", // "sitar" | "notes"
    stepMs = 380,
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
  const { items, totalSec } = buildSchedule(notes, stepMs);

  if (instrument === "notes") {
    const now = ctx.currentTime + 0.03;

    items.forEach(({ note, idx, start, dur }) => {
      if (note.hz > 0) {
        const osc = playReferenceTone(ctx, note.hz, now + start, dur * 0.92, 0.2);
        activeNodes.push(osc);
      }
      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    timers.push(setTimeout(() => onComplete?.(), totalSec * 1000 + 80));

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

    items.forEach(({ note, idx, start, dur }) => {
      if (note.hz > 0) {
        const midi = hzToMidi(note.hz);
        // Subtle dynamic shaping: fast passing notes sit slightly softer, sustained notes ring fuller
        const gain = dur <= 0.14 ? 1.05 : dur >= 0.45 ? 1.45 : 1.25;
        // Slight overlap (legato ring-out) so fast runs sound connected instead of choppy
        const ringDur = Math.max(dur + 0.28, 0.35);

        const node = sitar.play(midi, now + start, {
          duration: ringDur,
          gain,
          release: 0.35,
        });
        if (node) activeNodes.push(node);
      }
      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    timers.push(setTimeout(() => onComplete?.(), totalSec * 1000 + 350));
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
