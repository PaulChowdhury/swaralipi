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

export function playSingleTone(audioCtxRef, hz, durationSec = 0.45, instrument = "sitar") {
  if (!hz || hz <= 0) return;
  const ctx = getAudioCtx(audioCtxRef);
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;

  if (instrument === "violin") {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc2.type = "triangle";
    osc.frequency.setValueAtTime(hz, now);
    osc2.frequency.setValueAtTime(hz, now);
    osc2.detune.value = 4;

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1500, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.07);
    gain.gain.setValueAtTime(0.16, now + Math.max(0.1, durationSec - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.08);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + durationSec + 0.12);
    osc2.stop(now + durationSec + 0.12);
    return;
  }

  // Sitar: bright plucked sawtooth + jawari bandpass shimmer + natural decay
  const osc = ctx.createOscillator();
  const bodyFilter = ctx.createBiquadFilter();
  const jawariFilter = ctx.createBiquadFilter();
  const jawariGain = ctx.createGain();
  const master = ctx.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(hz, now);

  bodyFilter.type = "lowpass";
  bodyFilter.frequency.setValueAtTime(Math.min(3600, hz * 8), now);
  bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(700, hz * 2.5), now + durationSec + 0.15);

  jawariFilter.type = "bandpass";
  jawariFilter.frequency.setValueAtTime(2200, now);
  jawariFilter.Q.value = 2.4;
  jawariGain.gain.value = 0.55;

  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.28, now + 0.008); // snappy pluck
  master.gain.exponentialRampToValueAtTime(0.13, now + 0.09);
  master.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.25);

  osc.connect(bodyFilter);
  osc.connect(jawariFilter);
  jawariFilter.connect(jawariGain);
  bodyFilter.connect(master);
  jawariGain.connect(master);
  master.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.3);
}

export function playSequence(
  audioCtxRef,
  notes,
  {
    instrument = "sitar", // "sitar" | "violin"
    stepMs = 380,
    onNoteIndex,
    onComplete,
  } = {}
) {
  if (!notes?.length) return () => {};
  const ctx = getAudioCtx(audioCtxRef);
  if (!ctx) return () => {};

  const now = ctx.currentTime + 0.03;
  const timers = [];
  const stoppers = [];

  // Compress long dead-air gaps (> 0.35s) while keeping relative note durations intact
  const useRealTiming = notes.some((n) => (n.time ?? n.startTime ?? 0) > 0);
  const schedule = [];
  let cursor = 0;

  notes.forEach((note, idx) => {
    const rawDur = useRealTiming ? Number(note.duration ?? 0.35) : stepMs / 1000;
    const noteDur = Math.max(0.18, Math.min(rawDur, 1.6));

    if (idx > 0 && useRealTiming) {
      const prev = notes[idx - 1];
      const prevEnd = (prev.time ?? prev.startTime ?? 0) + Number(prev.duration ?? 0.35);
      const currStart = note.time ?? note.startTime ?? prevEnd;
      const realGap = Math.max(0, currStart - prevEnd);
      cursor += Math.min(realGap, 0.35);
    }

    schedule.push({ note, idx, start: cursor, dur: noteDur });
    cursor += noteDur;
  });

  const firstHz = schedule[0].note.hz > 0 ? schedule[0].note.hz : 261.63;

  if (instrument === "sitar") {
    // Continuous string with subtle pluck re-articulation + jawari shimmer + meend glide
    const osc = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const jawariFilter = ctx.createBiquadFilter();
    const jawariGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(firstHz, now);

    bodyFilter.type = "lowpass";
    bodyFilter.frequency.setValueAtTime(2400, now);

    jawariFilter.type = "bandpass";
    jawariFilter.frequency.setValueAtTime(2200, now);
    jawariFilter.Q.value = 2.4;
    jawariGain.gain.value = 0.5;

    gain.gain.setValueAtTime(0.0001, now);

    osc.connect(bodyFilter);
    osc.connect(jawariFilter);
    jawariFilter.connect(jawariGain);
    bodyFilter.connect(gain);
    jawariGain.connect(gain);
    gain.connect(ctx.destination);

    schedule.forEach(({ note, idx, start, dur }) => {
      const hz = note.hz > 0 ? note.hz : firstHz;
      const tStart = now + start;
      const glideSec = Math.min(0.08, dur * 0.25);

      if (idx === 0) {
        gain.gain.exponentialRampToValueAtTime(0.26, tStart + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.14, tStart + Math.min(0.12, dur * 0.6));
      } else {
        // Gentle mizrab pluck accent on each new note with smooth pitch transition
        osc.frequency.exponentialRampToValueAtTime(hz, tStart + glideSec);
        osc.frequency.setValueAtTime(hz, tStart + dur);

        gain.gain.setTargetAtTime(0.24, tStart, 0.008);
        gain.gain.setTargetAtTime(0.12, tStart + 0.04, 0.06);
      }

      bodyFilter.frequency.setTargetAtTime(Math.min(3600, hz * 7), tStart, 0.01);
      bodyFilter.frequency.setTargetAtTime(Math.max(850, hz * 2.6), tStart + 0.05, 0.1);

      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    const endTime = now + cursor;
    gain.gain.setTargetAtTime(0.0001, endTime, 0.08);

    osc.start(now);
    osc.stop(endTime + 0.35);

    stoppers.push(() => {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
        osc.stop(ctx.currentTime + 0.06);
      } catch (_) {}
    });
  } else {
    // Violin: continuous bowed string with gentle vibrato + smooth meend glides
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc2.type = "triangle";
    osc2.detune.value = 4;

    lfo.type = "sine";
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = 2.5;

    filter.type = "lowpass";
    filter.frequency.value = 1450;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(osc2.frequency);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.setValueAtTime(firstHz, now);
    osc2.frequency.setValueAtTime(firstHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.07);

    schedule.forEach(({ note, idx, start, dur }) => {
      const hz = note.hz > 0 ? note.hz : firstHz;
      const tStart = now + start;
      const glideSec = Math.min(0.09, dur * 0.28);

      if (idx > 0) {
        osc.frequency.exponentialRampToValueAtTime(hz, tStart + glideSec);
        osc2.frequency.exponentialRampToValueAtTime(hz, tStart + glideSec);
        osc.frequency.setValueAtTime(hz, tStart + dur);
        osc2.frequency.setValueAtTime(hz, tStart + dur);
      }

      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    const endTime = now + cursor;
    gain.gain.setValueAtTime(0.16, Math.max(now + 0.08, endTime - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime + 0.14);

    osc.start(now);
    osc2.start(now);
    lfo.start(now);
    osc.stop(endTime + 0.18);
    osc2.stop(endTime + 0.18);
    lfo.stop(endTime + 0.18);

    stoppers.push(() => {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
        osc.stop(ctx.currentTime + 0.06);
        osc2.stop(ctx.currentTime + 0.06);
        lfo.stop(ctx.currentTime + 0.06);
      } catch (_) {}
    });
  }

  timers.push(setTimeout(() => onComplete?.(), cursor * 1000 + 220));

  return () => {
    timers.forEach(clearTimeout);
    stoppers.forEach((fn) => fn());
  };
}

export const playContourGlide = playSequence;
