import os
import tempfile
import time
import librosa
import numpy as np
import soundfile as sf
import torch
from demucs import pretrained
from demucs.apply import apply_model
from scipy.ndimage import median_filter
from swift_f0 import SwiftF0

TONIC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

TONIC_HZ_MAP = {
    "C": 261.63,
    "C#": 277.18,  # Kali 1
    "D": 293.66,
    "D#": 311.13,  # Kali 2
    "E": 329.63,
    "F": 349.23,
    "F#": 369.99,  # Kali 3
    "G": 392.00,
    "G#": 415.30,  # Kali 4
    "A": 440.00,
    "A#": 466.16,  # Kali 5
    "B": 493.88,
}

SWARA_ROMAN = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"]
SWARA_DEVANAGARI = ["सा", "रे॒", "रे", "ग॒", "ग", "म", "म॑", "प", "ध॒", "ध", "नि॒", "नि"]

# 10 standard Hindustani Thaats + common pentatonic/Audav raags (semitone offsets from Sa)
THAAT_SCALES: dict[str, set[int]] = {
    "Bilawal": {0, 2, 4, 5, 7, 9, 11},
    "Kalyan (Yaman)": {0, 2, 4, 6, 7, 9, 11},
    "Khamaj": {0, 2, 4, 5, 7, 9, 10},
    "Kafi": {0, 2, 3, 5, 7, 9, 10},
    "Asavari": {0, 2, 3, 5, 7, 8, 10},
    "Bhairavi": {0, 1, 3, 5, 7, 8, 10},
    "Bhairav": {0, 1, 4, 5, 7, 8, 11},
    "Purvi": {0, 1, 4, 6, 7, 8, 11},
    "Marwa": {0, 1, 4, 6, 7, 9, 11},
    "Todi": {0, 1, 3, 6, 7, 8, 11},
    "Megh Malhar": {0, 2, 5, 7, 10},
    "Bhupali": {0, 2, 4, 7, 9},
    "Malkauns": {0, 3, 5, 8, 10},
}

_SWIFT_MODEL = None
_DEMUCS_MODEL = None
LAST_DEBUG: dict = {}


def _get_swift_model() -> SwiftF0:
    global _SWIFT_MODEL
    if _SWIFT_MODEL is None:
        _SWIFT_MODEL = SwiftF0()
    return _SWIFT_MODEL


def _get_demucs_model():
    global _DEMUCS_MODEL
    if _DEMUCS_MODEL is None:
        _DEMUCS_MODEL = pretrained.get_model("htdemucs")
        _DEMUCS_MODEL.cpu()
        _DEMUCS_MODEL.eval()
    return _DEMUCS_MODEL


def isolate_stems(
    input_path: str,
    is_instrumental: bool = False,
) -> tuple[str, np.ndarray, int, float, str]:
    """Run Demucs once, save the selected lead stem to a 16kHz mono WAV, and return (tmp_wav_path, other_stem_mono, target_sr, audio_duration_sec, lead_source)."""
    model = _get_demucs_model()
    target_sr = model.samplerate  # 44100 Hz for htdemucs

    y, _ = librosa.load(input_path, sr=target_sr, mono=False)
    if y.ndim == 1:
        y = np.stack([y, y], axis=0)

    audio_duration_sec = round(y.shape[1] / float(target_sr), 2)

    wav = torch.tensor(y, dtype=torch.float32).unsqueeze(0)  # (1, 2, N)
    with torch.no_grad():
        sources = apply_model(
            model,
            wav,
            device="cpu",
            shifts=0,
            split=True,
            overlap=0.1,
            progress=False,
        )[0]

    # htdemucs source order: ['drums', 'bass', 'other', 'vocals']
    vocals_idx = model.sources.index("vocals")
    other_idx = model.sources.index("other")

    vocals = sources[vocals_idx].mean(dim=0).cpu().numpy()
    other = sources[other_idx].mean(dim=0).cpu().numpy()

    if is_instrumental:
        lead = other + vocals
        lead_source = "demucs_other_plus_vocals"
    else:
        lead = vocals
        lead_source = "demucs_vocals"

    lead_16k = librosa.resample(lead, orig_sr=target_sr, target_sr=16000)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        tmp_wav = f.name
    sf.write(tmp_wav, lead_16k, 16000)
    return tmp_wav, other, target_sr, audio_duration_sec, lead_source


def _detect_sa_from_drone(other_audio: np.ndarray, sr: int) -> tuple[str, float] | None:
    """Detect Sa from the tanpura/accompaniment ('other') stem using a fast Sa+Pa CQT chroma score."""
    if other_audio is None or len(other_audio) < sr * 0.5:
        return None

    rms = float(np.sqrt(np.mean(other_audio ** 2)))
    if rms < 1e-4:
        return None

    # Downsample to 11025 Hz so CQT chroma runs in ~1s instead of minutes
    y_ds = librosa.resample(other_audio, orig_sr=sr, target_sr=11025)
    # Use only the middle up to 15 seconds if the clip is long
    max_samples = 11025 * 15
    if len(y_ds) > max_samples:
        start = (len(y_ds) - max_samples) // 2
        y_ds = y_ds[start : start + max_samples]

    chroma = librosa.feature.chroma_cqt(y=y_ds, sr=11025, bins_per_octave=24)
    energy_per_pc = np.sum(chroma, axis=1)

    # A true Hindustani Sa has strong energy on BOTH Sa (pc) and Pa (pc + 7)
    scores = np.array([
        energy_per_pc[pc] + 0.65 * energy_per_pc[(pc + 7) % 12]
        for pc in range(12)
    ])

    best_pc = int(np.argmax(scores))
    detected_tonic = TONIC_NAMES[best_pc]
    return detected_tonic, TONIC_HZ_MAP[detected_tonic]


def _detect_sa_from_f0(pitch_hz: np.ndarray, confidence: np.ndarray) -> tuple[str, float]:
    """Fallback: estimate Sa from lead F0 histogram when no drone/accompaniment stem is present."""
    valid_mask = np.isfinite(pitch_hz) & (pitch_hz > 0) & (confidence >= 0.70)
    valid_f0 = pitch_hz[valid_mask]
    valid_conf = confidence[valid_mask]

    if len(valid_f0) < 5:
        return "C#", TONIC_HZ_MAP["C#"]

    midi = 69.0 + 12.0 * np.log2(valid_f0 / 440.0)
    pitch_classes = np.mod(np.round(midi).astype(int), 12)

    hist = np.zeros(12, dtype=float)
    for pc, conf in zip(pitch_classes, valid_conf):
        hist[pc] += float(conf)

    opening_pc = int(np.bincount(pitch_classes[:15], minlength=12).argmax())
    hist[opening_pc] *= 1.25

    best_pc = int(np.argmax(hist))
    detected_tonic = TONIC_NAMES[best_pc]
    return detected_tonic, TONIC_HZ_MAP[detected_tonic]


def _detect_thaat(
    raw_notes: list[tuple[float, float, float]],
    sa_hz: float,
) -> tuple[str, set[int], float]:
    """Score Hindustani Thaats/pentatonic scales against a duration-weighted pitch-class histogram."""
    if not raw_notes or sa_hz <= 0:
        return "Chromatic", set(range(12)), 0.0

    hist = np.zeros(12, dtype=float)
    for start_t, end_t, hz in raw_notes:
        if hz <= 0:
            continue
        dur = max(0.01, end_t - start_t)
        total_cents = 1200.0 * np.log2(hz / sa_hz)
        pc = int(np.round(total_cents / 100.0)) % 12
        hist[pc] += dur

    total_dur = float(np.sum(hist))
    if total_dur <= 0:
        return "Chromatic", set(range(12)), 0.0

    hist_norm = hist / total_dur

    best_name = "Chromatic"
    best_scale = set(range(12))
    best_score = -1.0

    for name, scale in THAAT_SCALES.items():
        in_scale = sum(hist_norm[pc] for pc in scale)
        out_scale = 1.0 - in_scale
        # Small parsimony bonus so a tight 5-note raag (e.g. Megh Malhar) beats its 7-note superset (Khamaj/Kafi)
        # when the extra 2 notes are just brief wobble/ornament frames.
        parsimony_bonus = 0.04 * (7 - len(scale))
        score = in_scale - 0.55 * out_scale + parsimony_bonus
        if score > best_score:
            best_score = score
            best_name = name
            best_scale = scale

    # If fit is weak (< 0.72), fall back to Chromatic so we don't distort a mixed/chromatic clip
    in_ratio = float(sum(hist_norm[pc] for pc in best_scale))
    if in_ratio < 0.72:
        return "Chromatic", set(range(12)), round(in_ratio, 2)

    return best_name, best_scale, round(in_ratio, 2)


def format_swara(base: str, octave: int, script: str = "roman") -> str:
    if script == "devanagari":
        if octave < 0:
            return f"{base}."
        elif octave > 0:
            return f"{base}̇"
        return base
    else:
        if octave < 0:
            return f".{base}"
        elif octave > 0:
            return f"{base}'"
        return base


def _center_sa_octave(sa_hz: float, pitches_hz: list[float]) -> float:
    """Shift sa_hz by octaves so the median melody pitch sits in Madhya saptak [sa_hz, 2*sa_hz)."""
    valid = [p for p in pitches_hz if p and np.isfinite(p) and p > 0]
    if not valid or sa_hz <= 0:
        return sa_hz

    median_hz = float(np.median(valid))
    while median_hz < sa_hz * 0.95:
        sa_hz /= 2.0
    while median_hz >= sa_hz * 2.0:
        sa_hz *= 2.0
    return sa_hz


def _smooth_octave_jumps(
    raw_notes: list[tuple[float, float, float]],
    max_jump_semitones: float = 10.5,
) -> list[tuple[float, float, float]]:
    """Fold isolated ±12-semitone harmonic/taraf spikes back toward the global melodic center."""
    if len(raw_notes) < 2:
        return raw_notes

    valid_hz = [hz for (_, _, hz) in raw_notes if hz > 0]
    if not valid_hz:
        return raw_notes

    global_ref_hz = float(np.median(valid_hz))
    smoothed: list[tuple[float, float, float]] = []

    for start_t, end_t, hz in raw_notes:
        if hz <= 0:
            smoothed.append((start_t, end_t, hz))
            continue

        candidates = (hz, hz / 2.0, hz * 2.0)
        best_hz = min(
            candidates,
            key=lambda c: abs(12.0 * np.log2(c / global_ref_hz)),
        )
        orig_jump = abs(12.0 * np.log2(hz / global_ref_hz))
        chosen_hz = best_hz if orig_jump > max_jump_semitones else hz
        smoothed.append((start_t, end_t, chosen_hz))

    return smoothed


def _suggest_note_smoothing_ms(
    pitch_hz: np.ndarray,
    timestamps: np.ndarray,
    confidence: np.ndarray,
    confidence_threshold: float = 0.45,
) -> tuple[int, str]:
    """Estimate a recommended min_note_duration (ms) from pitch transition rate and confidence."""
    valid = np.isfinite(pitch_hz) & (pitch_hz > 0) & (confidence >= confidence_threshold)
    if int(np.sum(valid)) < 10:
        return 120, "Default balanced smoothing (limited voiced frames detected)."

    v_hz = pitch_hz[valid]
    v_t = timestamps[valid]
    v_conf = confidence[valid]

    duration = max(0.5, float(v_t[-1] - v_t[0]))
    midi = np.round(69.0 + 12.0 * np.log2(v_hz / 440.0))
    transitions = int(np.sum(midi[1:] != midi[:-1]))
    rate = transitions / duration  # pitch changes per second
    mean_conf = float(np.mean(v_conf))

    if rate >= 6.5:
        ms = 60
        reason = "Fast melodic movement detected — lower smoothing preserves quick runs."
    elif rate >= 3.5:
        ms = 100
        reason = "Medium-tempo phrasing detected — balanced smoothing keeps grace notes clean."
    else:
        ms = 160
        reason = "Slow, sustained phrasing detected — higher smoothing reduces glide blips."

    if mean_conf < 0.65:
        ms = min(220, ms + 30)
        reason += " Nudged up slightly for noisy or reverberant audio."

    return ms, reason


def hz_to_swara(
    hz: float,
    sa_hz: float,
    allowed_semitones: set[int] | None = None,
    duration_sec: float = 0.0,
) -> tuple[int, int]:
    total_cents = 1200.0 * np.log2(hz / sa_hz)
    nearest_semitone = int(np.round(total_cents / 100.0))
    cents_off = abs(total_cents - nearest_semitone * 100.0)
    octave = nearest_semitone // 12
    semitone_idx = nearest_semitone % 12

    # Soft scale snapping: snap borderline/short notes into the detected Thaat/Raag,
    # but allow sustained, tightly-tuned out-of-scale (vivadi/accidental) notes through.
    if allowed_semitones and semitone_idx not in allowed_semitones:
        is_strong_accidental = duration_sec >= 0.25 and cents_off <= 25.0
        if not is_strong_accidental:
            best_semi = min(
                allowed_semitones,
                key=lambda s: min(abs(s - semitone_idx), 12 - abs(s - semitone_idx)),
            )
            # Adjust octave if wrapping across Sa/Ni boundary
            diff = best_semi - semitone_idx
            if diff > 6:
                octave -= 1
            elif diff < -6:
                octave += 1
            semitone_idx = best_semi

    return semitone_idx, octave


def analyze_with_swiftf0(
    file_path: str,
    sa_tonic: str = "C#",
    min_note_duration_sec: float = 0.06,
    auto_detect_sa: bool = True,
    auto_smoothing: bool = False,
    is_instrumental: bool = False,
    merge_gap_sec: float = 0.12,
    raag_override: str = "Auto",
    fmin: float = 80.0,
    fmax: float = 1000.0,
    confidence_threshold: float = 0.45,
) -> tuple[str, list[dict], dict]:
    """Isolate vocals/accompaniment with Demucs, detect Sa from the drone stem, and track pitch with SwiftF0."""
    t_total = time.perf_counter()
    swift_model = _get_swift_model()

    tmp_wav = None
    other_stem = None
    other_sr = 44100
    audio_duration_sec = 0.0
    lead_source = "demucs_vocals"
    demucs_sec = 0.0
    swiftf0_sec = 0.0
    sa_detect_sec = 0.0

    try:
        t0 = time.perf_counter()
        tmp_wav, other_stem, other_sr, audio_duration_sec, lead_source = isolate_stems(
            file_path,
            is_instrumental=is_instrumental,
        )
        demucs_sec = round(time.perf_counter() - t0, 2)

        t0 = time.perf_counter()
        result = swift_model.detect_file(tmp_wav, fmin=fmin, fmax=fmax)
        swiftf0_sec = round(time.perf_counter() - t0, 2)
    finally:
        if tmp_wav and os.path.exists(tmp_wav):
            os.remove(tmp_wav)

    pitch_hz = np.asarray(result.pitch_hz, dtype=float)
    timestamps = np.asarray(result.timestamps, dtype=float)
    confidence = np.asarray(result.confidence, dtype=float)

    suggested_ms, smoothing_reason = _suggest_note_smoothing_ms(
        pitch_hz, timestamps, confidence, confidence_threshold
    )
    if auto_smoothing:
        min_note_duration_sec = suggested_ms / 1000.0

    t0 = time.perf_counter()
    sa_source = "manual"
    if auto_detect_sa:
        drone_result = _detect_sa_from_drone(other_stem, other_sr)
        if drone_result is not None:
            detected_tonic, sa_hz = drone_result
            sa_source = "demucs_other_drone"
        else:
            detected_tonic, sa_hz = _detect_sa_from_f0(pitch_hz, confidence)
            sa_source = "lead_f0_fallback"
    else:
        detected_tonic = sa_tonic
        sa_hz = TONIC_HZ_MAP.get(sa_tonic, 277.18)
    sa_detect_sec = round(time.perf_counter() - t0, 2)

    # Light 3-frame median filter on voiced pitch to curb 1-frame Ma/Pa and Ga/ga chatter
    voiced_mask = np.isfinite(pitch_hz) & (pitch_hz > 0) & (confidence >= confidence_threshold)
    smooth_hz = pitch_hz.copy()
    if np.sum(voiced_mask) >= 3:
        smooth_hz[voiced_mask] = median_filter(pitch_hz[voiced_mask], size=3)

    # First pass: group consecutive voiced frames by quantized pitch (MIDI semitone)
    # with hysteresis so brief vibrato/meend dips don't split Ga/ga or Ma/Pa
    t_seg = time.perf_counter()
    valid_raw_notes: list[tuple[float, float, float]] = []
    current_midi = None
    current_start = 0.0
    current_hz_values: list[float] = []
    pending_midi = None
    pending_count = 0
    MIN_SWITCH_FRAMES = 4  # require 4 consecutive frames before switching pitch

    def flush(end_t: float):
        nonlocal current_midi, current_hz_values, pending_midi, pending_count
        if current_midi is not None and current_hz_values:
            if (end_t - current_start) >= min_note_duration_sec:
                valid_raw_notes.append(
                    (current_start, end_t, float(np.median(current_hz_values)))
                )
        current_midi = None
        current_hz_values = []
        pending_midi = None
        pending_count = 0

    for i, hz in enumerate(smooth_hz):
        t = float(timestamps[i])
        if not np.isfinite(hz) or hz <= 0 or confidence[i] < confidence_threshold:
            flush(t)
            continue

        midi_note = int(np.round(69.0 + 12.0 * np.log2(hz / 440.0)))
        if current_midi is None:
            current_midi = midi_note
            current_start = t
            current_hz_values = [float(hz)]
        elif midi_note == current_midi:
            pending_midi = None
            pending_count = 0
            current_hz_values.append(float(hz))
        else:
            if midi_note == pending_midi:
                pending_count += 1
            else:
                pending_midi = midi_note
                pending_count = 1

            if pending_count >= MIN_SWITCH_FRAMES:
                flush(t)
                current_midi = midi_note
                current_start = t
                current_hz_values = [float(hz)]
            else:
                current_hz_values.append(float(hz))

    if len(timestamps) > 0:
        flush(float(timestamps[-1]))

    if is_instrumental:
        valid_raw_notes = _smooth_octave_jumps(valid_raw_notes)

    # Center Sa into Madhya saptak based on the median detected note pitch
    raw_hz_list = [avg_hz for (_, _, avg_hz) in valid_raw_notes]
    sa_hz_before = sa_hz
    sa_hz = _center_sa_octave(sa_hz, raw_hz_list)

    # Use manual Raag/Thaat override if provided, otherwise auto-detect
    override_clean = (raag_override or "Auto").strip()
    if override_clean and override_clean != "Auto":
        if override_clean == "Chromatic":
            detected_thaat = "Chromatic"
            allowed_semitones = set(range(12))
            thaat_confidence = 1.0
        elif override_clean in THAAT_SCALES:
            detected_thaat = override_clean
            allowed_semitones = THAAT_SCALES[override_clean]
            thaat_confidence = 1.0
        else:
            detected_thaat, allowed_semitones, thaat_confidence = _detect_thaat(valid_raw_notes, sa_hz)
    else:
        detected_thaat, allowed_semitones, thaat_confidence = _detect_thaat(valid_raw_notes, sa_hz)

    # Convert to swaras and merge adjacent identical swaras across tiny gaps
    notes: list[dict] = []
    for start_t, end_t, avg_hz in valid_raw_notes:
        dur = end_t - start_t
        semitone_idx, octave = hz_to_swara(
            avg_hz,
            sa_hz,
            allowed_semitones=allowed_semitones,
            duration_sec=dur,
        )
        swara_roman = format_swara(SWARA_ROMAN[semitone_idx], octave, "roman")
        swara_devanagari = format_swara(SWARA_DEVANAGARI[semitone_idx], octave, "devanagari")

        if (
            notes
            and notes[-1]["swara"] == swara_roman
            and (start_t - notes[-1]["endTime"]) < merge_gap_sec
        ):
            notes[-1]["endTime"] = round(end_t, 2)
            notes[-1]["duration"] = round(notes[-1]["endTime"] - notes[-1]["startTime"], 2)
            notes[-1]["avgHz"] = round((notes[-1]["avgHz"] + avg_hz) / 2.0, 1)
        else:
            notes.append({
                "swara": swara_roman,
                "swaraDevanagari": swara_devanagari,
                "octave": octave,
                "startTime": round(start_t, 2),
                "endTime": round(end_t, 2),
                "duration": round(dur, 2),
                "avgHz": round(avg_hz, 1),
                "cents": int(round(((1200.0 * np.log2(avg_hz / sa_hz) + 50.0) % 100.0) - 50.0)) if avg_hz > 0 else 0,
            })

    # Drop isolated <=0.12s spikes where both neighbors sit close together
    cleaned: list[dict] = []
    for i, n in enumerate(notes):
        if (
            0 < i < len(notes) - 1
            and n["duration"] <= 0.12
            and n["avgHz"] > 0
            and notes[i - 1]["avgHz"] > 0
            and notes[i + 1]["avgHz"] > 0
        ):
            prev_jump = abs(12.0 * np.log2(n["avgHz"] / notes[i - 1]["avgHz"]))
            next_jump = abs(12.0 * np.log2(n["avgHz"] / notes[i + 1]["avgHz"]))
            neighbor_gap = abs(12.0 * np.log2(notes[i - 1]["avgHz"] / notes[i + 1]["avgHz"]))
            if (prev_jump >= 10.0 and next_jump >= 10.0) or (
                prev_jump >= 5.5 and next_jump >= 5.5 and neighbor_gap <= 2.5
            ):
                continue
        cleaned.append(n)
    notes = cleaned

    segment_sec = round(time.perf_counter() - t_seg, 2)
    total_sec = round(time.perf_counter() - t_total, 2)

    LAST_DEBUG.clear()
    LAST_DEBUG.update({
        "tonic": detected_tonic,
        "sa_source": sa_source,
        "lead_source": lead_source,
        "sa_before": round(float(sa_hz_before), 1),
        "sa_after": round(float(sa_hz), 1),
        "median_hz": round(float(np.median(raw_hz_list)), 1) if raw_hz_list else 0.0,
        "detected_thaat": detected_thaat,
        "thaat_confidence": thaat_confidence,
        "note_count": len(notes),
        "audio_duration_sec": audio_duration_sec,
        "demucs_sec": demucs_sec,
        "swiftf0_sec": swiftf0_sec,
        "sa_detect_sec": sa_detect_sec,
        "segment_sec": segment_sec,
        "total_sec": total_sec,
        "suggested_smoothing_ms": suggested_ms,
        "smoothing_reason": smoothing_reason,
    })

    return detected_tonic, notes, dict(LAST_DEBUG)
