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

/**
 * Karplus-Strong physical modeling: synthesizes a realistic plucked string
 * with natural metallic decay and subtle jawari shimmer.
 */
function createSitarPluckBuffer(ctx, hz, durationSec = 1.8) {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * durationSec));
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);

  const period = Math.max(2, Math.round(sr / hz));
  const ring = new Float32Array(period);

  // Mizrab pluck excitation: filtered noise burst biased slightly bright for jawari edge
  let prevNoise = 0;
  for (let i = 0; i < period; i++) {
    const white = Math.random() * 2 - 1;
    // Slight high-pass feel gives the crisp steel-string pluck
    const sample = white * 0.7 + (white - prevNoise) * 0.3;
    prevNoise = white;
    ring[i] = sample * 0.85;
  }

  let idx = 0;
  let last = 0;
  // Slightly higher damping on very high notes so they don't sound shrill
  const decay = hz > 500 ? 0.992 : 0.996;

  for (let i = 0; i < length; i++) {
    const curr = ring[idx];
    // Averaging filter simulates energy loss on the string & warm body resonance
    const next = ((curr + last) * 0.5) * decay;
    data[i] = curr;
    ring[idx] = next;
    last = curr;
    idx = (idx + 1) % period;
  }

  return buffer;
}

function playSitarPluck(ctx, hz, startTime, durationSec, outputNode) {
  const totalDur = Math.max(durationSec + 0.65, 1.1);
  const buffer = createSitarPluckBuffer(ctx, hz, totalDur);

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  // Subtle jawari bridge resonance (mid-high presence without harsh buzz)
  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = Math.min(2400, hz * 4);
  body.Q.value = 1.6;
  body.gain.value = 4.5;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(Math.min(4800, hz * 10), startTime);
  lp.frequency.exponentialRampToValueAtTime(Math.max(1100, hz * 3), startTime + totalDur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(0.75, startTime + 0.005);
  gain.gain.setValueAtTime(0.65, startTime + Math.min(durationSec, 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalDur);

  src.connect(body);
  body.connect(lp);
  lp.connect(gain);
  gain.connect(outputNode);

  src.start(startTime);
  src.stop(startTime + totalDur + 0.05);
  return src;
}

function startSoftDrone(ctx, saHz, startTime, endTime, outputNode) {
  const droneNodes = [];
  // Subtle Sa + Pa (below) tanpura bed so Raag Yaman / melodies feel grounded
  const baseSa = saHz > 220 ? saHz / 2 : saHz;
  const freqs = [baseSa, baseSa * 1.498]; // Sa + Pa

  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();

    osc.type = "triangle";
    osc.frequency.value = f;
    lp.type = "lowpass";
    lp.frequency.value = 550;

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(i === 0 ? 0.045 : 0.025, startTime + 0.4);
    g.gain.setValueAtTime(i === 0 ? 0.045 : 0.025, Math.max(startTime + 0.5, endTime - 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, endTime + 0.6);

    osc.connect(lp);
    lp.connect(g);
    g.connect(outputNode);

    osc.start(startTime);
    osc.stop(endTime + 0.65);
    droneNodes.push(osc);
  });

  return droneNodes;
}

export function playSingleTone(audioCtxRef, hz, durationSec = 0.7, instrument = "sitar") {
  if (!hz || hz <= 0) return;
  const ctx = getAudioCtx(audioCtxRef);
  if (!ctx) return;

  const now = ctx.currentTime + 0.01;
  if (instrument === "sitar") {
    playSitarPluck(ctx, hz, now, durationSec, ctx.destination);
    return;
  }

  // Warm Violin single note
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc2.type = "sine";
  osc.frequency.setValueAtTime(hz, now);
  osc2.frequency.setValueAtTime(hz * 2, now);

  const g2 = ctx.createGain();
  g2.gain.value = 0.15;

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1250, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.24, now + 0.09);
  gain.gain.setValueAtTime(0.2, now + Math.max(0.12, durationSec - 0.12));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.18);

  osc.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + durationSec + 0.22);
  osc2.stop(now + durationSec + 0.22);
}

export function playSequence(
  audioCtxRef,
  notes,
  {
    instrument = "sitar", // "sitar" | "violin"
    stepMs = 460,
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
      cursor += Math.min(realGap, 0.3);
    }

    schedule.push({ note, idx, start: cursor, dur: noteDur });
    cursor += noteDur;
  });

  const endTime = now + cursor;
  const firstHz = schedule[0].note.hz > 0 ? schedule[0].note.hz : 261.63;

  // Estimate Sa from the lowest/first note for a gentle grounding tanpura drone
  const saNote = notes.find((n) => n.swara === "Sa" || n.swara === "सा");
  const droneSaHz = saNote?.hz || firstHz;
  const droneNodes = startSoftDrone(ctx, droneSaHz, now, endTime, ctx.destination);
  stoppers.push(() => {
    droneNodes.forEach((n) => {
      try {
        n.stop();
      } catch (_) {}
    });
  });

  if (instrument === "sitar") {
    schedule.forEach(({ note, idx, start, dur }) => {
      const hz = note.hz > 0 ? note.hz : firstHz;
      const src = playSitarPluck(ctx, hz, now + start, dur, ctx.destination);
      stoppers.push(() => {
        try {
          src.stop();
        } catch (_) {}
      });
      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });
  } else {
    // Warm bowed Violin with smooth meend glides and subtle vibrato
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc2.type = "sine";
    g2.gain.value = 0.16;

    lfo.type = "sine";
    lfo.frequency.value = 5.0;
    lfoGain.gain.value = 2.0;

    filter.type = "lowpass";
    filter.frequency.value = 1200;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(osc2.frequency);

    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.setValueAtTime(firstHz, now);
    osc2.frequency.setValueAtTime(firstHz * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.09);

    schedule.forEach(({ note, idx, start, dur }) => {
      const hz = note.hz > 0 ? note.hz : firstHz;
      const tStart = now + start;
      const glideSec = Math.min(0.11, dur * 0.3);

      if (idx > 0) {
        osc.frequency.exponentialRampToValueAtTime(hz, tStart + glideSec);
        osc2.frequency.exponentialRampToValueAtTime(hz * 2, tStart + glideSec);
        osc.frequency.setValueAtTime(hz, tStart + dur);
        osc2.frequency.setValueAtTime(hz * 2, tStart + dur);
      }

      timers.push(setTimeout(() => onNoteIndex?.(idx), start * 1000));
    });

    gain.gain.setValueAtTime(0.22, Math.max(now + 0.1, endTime - 0.1));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime + 0.2);

    osc.start(now);
    osc2.start(now);
    lfo.start(now);
    osc.stop(endTime + 0.25);
    osc2.stop(endTime + 0.25);
    lfo.stop(endTime + 0.25);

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

  timers.push(setTimeout(() => onComplete?.(), cursor * 1000 + 350));

  return () => {
    timers.forEach(clearTimeout);
    stoppers.forEach((fn) => fn());
  };
}

export const playContourGlide = playSequence;
