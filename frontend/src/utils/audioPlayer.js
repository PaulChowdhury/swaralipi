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
  glideRatio = 0.35, // 35% of each note spent gliding in from the previous pitch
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

  // Warm triangle + subtle low-pass feels much closer to vocal/tanpura-friendly tone than sine
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;

  osc.type = "triangle";
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime + 0.03;
  const stepSec = stepMs / 1000;
  const glideSec = stepSec * glideRatio;

  const firstHz = notes[0].hz > 0 ? notes[0].hz : 220;
  osc.frequency.setValueAtTime(firstHz, now);

  // Soft fade in
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.06);

  // Schedule smooth meend glides across every note
  const timers = [];
  notes.forEach((note, idx) => {
    const noteStart = now + idx * stepSec;
    const hz = note.hz > 0 ? note.hz : firstHz;

    if (idx > 0) {
      // Glide smoothly from previous note into this note over glideSec
      osc.frequency.exponentialRampToValueAtTime(hz, noteStart + glideSec);
      // Hold steady on the target swara for the rest of the step
      osc.frequency.setValueAtTime(hz, noteStart + stepSec);
    }

    // Sync UI highlight + playhead
    timers.push(
      setTimeout(() => {
        onNoteIndex?.(idx);
      }, idx * stepMs)
    );
  });

  // Soft fade out at the end
  const endTime = now + notes.length * stepSec;
  gain.gain.setValueAtTime(0.22, endTime - 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime + 0.05);

  osc.start(now);
  osc.stop(endTime + 0.06);

  timers.push(
    setTimeout(() => {
      onComplete?.();
    }, notes.length * stepMs + 60)
  );

  // Return a clean stop/cancel function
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
