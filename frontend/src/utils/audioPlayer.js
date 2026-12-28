export function playSingleTone(audioCtxRef, hz, durationSec = 0.35) {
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

export function playContourGlide(audioCtxRef, notes, {
  stepMs = 420,
  glideRatio = 0.28, // percentage of each note spent gliding in from the previous pitch
  onNoteIndex,
  onComplete,
} = {}) {
  if (!notes?.length) return () => {};

  if (!audioCtxRef.current) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioCtxRef.current = new AudioCtx();
  }
  const ctx = audioCtxRef.current;
  if (ctx.state === "suspended") ctx.resume();

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;

  osc.type = "triangle";
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime + 0.03;
  const defaultStepSec = stepMs / 1000;
  const useRealTiming = notes.some((n) => (n.time ?? n.startTime ?? 0) > 0);
  const baseStart = useRealTiming ? (notes[0].time ?? notes[0].startTime ?? 0) : 0;

  const firstHz = notes[0].hz > 0 ? notes[0].hz : 220;
  osc.frequency.setValueAtTime(firstHz, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.04);

  const timers = [];
  let maxEndSec = 0;

  notes.forEach((note, idx) => {
    const startOffset = useRealTiming
      ? Math.max(0, (note.time ?? note.startTime ?? 0) - baseStart)
      : idx * defaultStepSec;
    const rawDur = useRealTiming
      ? (note.duration ?? (notes[idx + 1] ? (notes[idx + 1].time ?? notes[idx + 1].startTime ?? 0) - (note.time ?? note.startTime ?? 0) : defaultStepSec))
      : defaultStepSec;
    const noteDur = Math.max(0.12, Math.min(rawDur, 4.0));
    const noteStart = now + startOffset;
    const noteEnd = noteStart + noteDur;
    const glideSec = Math.min(0.12, noteDur * glideRatio);
    const hz = note.hz > 0 ? note.hz : firstHz;

    if (idx > 0) {
      const prevNote = notes[idx - 1];
      const prevEndOffset = useRealTiming
        ? Math.max(0, (prevNote.time ?? prevNote.startTime ?? 0) - baseStart + (prevNote.duration ?? defaultStepSec))
        : idx * defaultStepSec;
      const gap = startOffset - prevEndOffset;

      if (gap > 0.15) {
        // Brief pause between phrases: dip volume gently and jump cleanly
        gain.gain.setTargetAtTime(0.0001, now + prevEndOffset, 0.02);
        osc.frequency.setValueAtTime(hz, noteStart);
        gain.gain.setTargetAtTime(0.22, noteStart, 0.025);
      } else {
        // Connected phrase: smooth meend glide into the next swara
        osc.frequency.exponentialRampToValueAtTime(hz, noteStart + glideSec);
        osc.frequency.setValueAtTime(hz, noteEnd);
      }
    }

    maxEndSec = Math.max(maxEndSec, startOffset + noteDur);

    timers.push(
      setTimeout(() => {
        onNoteIndex?.(idx);
      }, startOffset * 1000)
    );
  });

  const endTime = now + maxEndSec;
  gain.gain.setValueAtTime(0.22, Math.max(now + 0.05, endTime - 0.06));
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime + 0.05);

  osc.start(now);
  osc.stop(endTime + 0.06);

  timers.push(
    setTimeout(() => {
      onComplete?.();
    }, maxEndSec * 1000 + 60)
  );

  return () => {
    timers.forEach(clearTimeout);
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      osc.stop(ctx.currentTime + 0.06);
    } catch (_) {
      // Oscillator already stopped
    }
  };
}
