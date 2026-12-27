from dataclasses import dataclass
import numpy as np
from swift_f0 import SwiftF0, segment_notes
import os
import tempfile
import librosa
import soundfile as sf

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

# Singleton so the ~14K-parameter ONNX model loads only once per worker
_SWIFT_MODEL: SwiftF0 | None = None

LAST_DEBUG: dict = {}


def _get_swift_model() -> SwiftF0:
    global _SWIFT_MODEL
    if _SWIFT_MODEL is None:
        _SWIFT_MODEL = SwiftF0()
    return _SWIFT_MODEL


def format_swara(base: str, octave: int, script: str = "roman") -> str:
    if script == "devanagari":
        if octave < 0:
            return f"{base}."
        if octave > 0:
            return f"{base}\u0307"
        return base
    if octave < 0:
        return f".{base}"
    if octave > 0:
        return f"{base}'"
    return base


def hz_to_tonic_name(hz: float) -> str:
    """Snap an arbitrary Hz value to the nearest Western pitch class name."""
    midi = 69.0 + 12.0 * np.log2(hz / 440.0)
    pc = int(np.round(midi)) % 12
    return TONIC_NAMES[pc]


def hz_to_swara(hz: float, sa_hz: float) -> tuple[int, int]:
    """Return (semitone_index 0-11, octave_offset relative to Sa)."""
    total_cents = 1200.0 * np.log2(hz / sa_hz)
    nearest_semitone = int(np.round(total_cents / 100.0))
    octave = nearest_semitone // 12
    semitone_idx = nearest_semitone % 12
    return semitone_idx, octave


def _center_sa_octave(sa_hz: float, pitches_hz: list[float]) -> float:
    """Shift sa_hz by octaves so the median melody pitch sits in Madhya saptak."""
    valid = [p for p in pitches_hz if p and np.isfinite(p) and p > 0]
    if not valid or sa_hz <= 0:
        return sa_hz

    median_hz = float(np.median(valid))
    # If median pitch is well below Sa (e.g., A3=220 vs A4=440), halve Sa
    while median_hz < sa_hz * 0.95:
        sa_hz /= 2.0
    # If median pitch is far above Sa, double Sa
    while median_hz > sa_hz * 2.0:
        sa_hz *= 2.0
    return sa_hz


def _detect_sa_from_swiftf0(result) -> tuple[str, float]:
    """Fallback tonic estimator using SwiftF0 pitch & confidence frames."""
    pitches = np.asarray(result.pitch_hz, dtype=float)
    confs = np.asarray(result.confidence, dtype=float)

    valid_mask = np.isfinite(pitches) & (pitches > 0) & (confs >= 0.5)
    valid_f0 = pitches[valid_mask]
    valid_confs = confs[valid_mask]

    if len(valid_f0) < 5:
        return "C#", TONIC_HZ_MAP["C#"]

    midi = 69.0 + 12.0 * np.log2(valid_f0 / 440.0)
    pitch_classes = np.mod(np.round(midi).astype(int), 12)

    hist = np.zeros(12, dtype=float)
    for pc, conf in zip(pitch_classes, valid_confs):
        hist[pc] += float(conf)

    # Slight boost for the opening stable pitch
    opening_pc = int(np.bincount(pitch_classes[:15], minlength=12).argmax())
    hist[opening_pc] *= 1.25

    best_pc = int(np.argmax(hist))
    detected_tonic = TONIC_NAMES[best_pc]

    median_midi = float(np.median(midi))
    base_sa_hz = TONIC_HZ_MAP[detected_tonic]
    sa_midi_candidates = [
        69.0 + 12.0 * np.log2((base_sa_hz * (2 ** shift)) / 440.0)
        for shift in (-2, -1, 0, 1)
    ]
    best_shift = min(
        (-2, -1, 0, 1),
        key=lambda s: abs(sa_midi_candidates[s + 2] - (median_midi - 4.0)),
    )
    return detected_tonic, float(base_sa_hz * (2 ** best_shift))


def detect_sa_compiam(file_path: str) -> tuple[str, float] | None:
    """
    Estimate tonic (Sa) in Hz using compiam's Indian Art Music tonic identifier.
    Returns (tonic_name, sa_hz) or None if compiam is unavailable/fails.
    """
    try:
        from compiam.melody import tonic_identification
    except ImportError:
        return None

    try:
        # Call compiam tonic identifier (handles common return shapes across versions)
        tonic_hz = None
        if hasattr(tonic_identification, "identify_tonic"):
            tonic_hz = tonic_identification.identify_tonic(file_path)
        elif hasattr(tonic_identification, "get_tonic"):
            tonic_hz = tonic_identification.get_tonic(file_path)
        elif callable(tonic_identification):
            tonic_hz = tonic_identification(file_path)

        if isinstance(tonic_hz, (tuple, list)):
            tonic_hz = tonic_hz[0]
        tonic_hz = float(tonic_hz)
        if not np.isfinite(tonic_hz) or tonic_hz <= 0:
            return None

        return hz_to_tonic_name(tonic_hz), tonic_hz
    except Exception:
        return None


def analyze_with_swiftf0(
    file_path: str,
    sa_tonic: str = "C#",
    min_note_duration_sec: float = 0.08,
    auto_detect_sa: bool = True,
    fmin: float | None = None,
    fmax: float | None = None,
) -> tuple[str, list[dict]]:
    """
    Analyze an audio file using SwiftF0 pitch tracking + note segmentation,
    with compiam for Hindustani-aware tonic (Sa) detection.
    """
    model = _get_swift_model()
    y, sr = librosa.load(file_path, sr=16000, mono=True)
    tmp_wav = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
            tmp_wav = f.name
        sf.write(tmp_wav, y, sr)
        result = model.detect_file(tmp_wav, fmin=fmin, fmax=fmax)
    finally:
        if tmp_wav and os.path.exists(tmp_wav):
            os.remove(tmp_wav)

    if auto_detect_sa:
        compiam_sa = detect_sa_compiam(file_path)
        if compiam_sa is not None:
            detected_tonic, sa_hz = compiam_sa
        else:
            detected_tonic, sa_hz = _detect_sa_from_swiftf0(result)
    else:
        detected_tonic = sa_tonic
        sa_hz = TONIC_HZ_MAP.get(sa_tonic, 277.18)

    pitch_hold_ms = max(40.0, float(min_note_duration_sec) * 1000.0)
    raw_notes = segment_notes(result, pitch_hold_ms=pitch_hold_ms)

    # Filter valid notes first so octave centering uses the actual melody range
    valid_raw_notes = []
    for n in raw_notes:
        duration = float(n.end - n.start)
        avg_hz = float(getattr(n, "pitch_hz", 0.0))
        if duration >= min_note_duration_sec and avg_hz > 0:
            valid_raw_notes.append((n, duration, avg_hz))

    raw_hz_list = [avg_hz for (_, _, avg_hz) in valid_raw_notes]
    sa_hz_before = sa_hz
    sa_hz = _center_sa_octave(sa_hz, raw_hz_list)
    LAST_DEBUG.clear()
    LAST_DEBUG.update({
        "tonic": detected_tonic,
        "sa_before": round(float(sa_hz_before), 1),
        "sa_after": round(float(sa_hz), 1),
        "median_hz": round(float(np.median(raw_hz_list)), 1) if raw_hz_list else 0.0,
        "note_count": len(raw_hz_list),
    })
    if raw_hz_list:
        print(
            f"[DEBUG] tonic={detected_tonic} median_hz={np.median(raw_hz_list):.1f} "
            f"sa_before={sa_hz_before:.1f} sa_after={sa_hz:.1f} count={len(raw_hz_list)}"
        )

    notes: list[dict] = []
    for n, duration, avg_hz in valid_raw_notes:
        semitone_idx, octave = hz_to_swara(avg_hz, sa_hz)
        cents = int(round(((1200.0 * np.log2(avg_hz / sa_hz)) + 50.0) % 100.0 - 50.0))

        notes.append(
            {
                "swara": format_swara(SWARA_ROMAN[semitone_idx], octave, "roman"),
                "swaraDevanagari": format_swara(SWARA_DEVANAGARI[semitone_idx], octave, "devanagari"),
                "octave": octave,
                "startTime": round(float(n.start), 2),
                "endTime": round(float(n.end), 2),
                "duration": round(duration, 2),
                "avgHz": round(avg_hz, 1),
                "cents": cents,
            }
        )

    return detected_tonic, notes