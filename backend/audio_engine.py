from dataclasses import dataclass
from hindustani_pitch import analyze_with_swiftf0
import librosa
import numpy as np

TONIC_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

# Map standard tonic names to their base Hz (Octave 4 / typical vocal & sitar lead range)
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

# 12 Hindustani swaras indexed by semitone offset from Sa
SWARA_ROMAN = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"]
SWARA_DEVANAGARI = ["सा", "रे॒", "रे", "ग॒", "ग", "म", "म॑", "प", "ध॒", "ध", "नि॒", "नि"]


@dataclass
class SwaraNote:
    swara_roman: str
    swara_devanagari: str
    octave: int  # -1 = Mandra (lower), 0 = Madhya (middle), 1 = Taar (upper)
    start_time: float
    end_time: float
    avg_hz: float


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


def detect_sa(f0: np.ndarray, voiced_flag: np.ndarray, voiced_probs: np.ndarray) -> tuple[str, float]:
    """
    Estimate the tonic (Sa) pitch class and base Hz from voiced f0 frames.
    Combines pitch-class duration/confidence histogram with the first stable note.
    """
    valid_mask = (~np.isnan(f0)) & voiced_flag & (voiced_probs >= 0.60)
    valid_f0 = f0[valid_mask]
    valid_probs = voiced_probs[valid_mask]

    if len(valid_f0) < 5:
        return "C#", TONIC_HZ_MAP["C#"]

    # Convert Hz to continuous MIDI note numbers (C4 = 60, A4 = 69)
    midi = 69.0 + 12.0 * np.log2(valid_f0 / 440.0)
    pitch_classes = np.mod(np.round(midi).astype(int), 12)

    # Confidence-weighted pitch class histogram
    hist = np.zeros(12, dtype=float)
    for pc, prob in zip(pitch_classes, valid_probs):
        hist[pc] += float(prob)

    # Slight boost for the first stable note (~first 15 valid frames)
    opening_pc = int(np.bincount(pitch_classes[:15], minlength=12).argmax())
    hist[opening_pc] *= 1.25

    best_pc = int(np.argmax(hist))
    detected_tonic = TONIC_NAMES[best_pc]

    # Place Sa in the octave closest to the median pitch of the recording
    median_midi = float(np.median(midi))
    base_sa_hz = TONIC_HZ_MAP[detected_tonic]
    sa_midi_candidates = [
        69.0 + 12.0 * np.log2((base_sa_hz * (2 ** shift)) / 440.0)
        for shift in (-2, -1, 0, 1)
    ]
    best_shift = min((-2, -1, 0, 1), key=lambda s: abs(sa_midi_candidates[s + 2] - (median_midi - 4.0)))
    sa_hz = base_sa_hz * (2 ** best_shift)

    return detected_tonic, float(sa_hz)


def hz_to_swara(hz: float, sa_hz: float) -> tuple[int, int]:
    """Return (semitone_index 0-11, octave_offset relative to Sa)."""
    total_cents = 1200.0 * np.log2(hz / sa_hz)
    nearest_semitone = int(np.round(total_cents / 100.0))
    octave = nearest_semitone // 12
    semitone_idx = nearest_semitone % 12
    return semitone_idx, octave


def analyze_audio(
    file_path: str,
    sa_tonic: str = "C#",
    min_note_duration_sec: float = 0.06,
    use_hpss: bool = False,
    auto_detect_sa: bool = True,
    auto_smoothing: bool = False,
    is_instrumental: bool = False,
    merge_gap_sec: float = 0.12,
    raag_override: str = "Auto",
    confidence_threshold: float = 0.45,
) -> tuple[str, list[dict], dict]:
    """Analyze an audio file using SwiftF0 and return (detected_tonic, smoothed_swara_notes, debug)."""
    return analyze_with_swiftf0(
        file_path=file_path,
        sa_tonic=sa_tonic,
        min_note_duration_sec=min_note_duration_sec,
        auto_detect_sa=auto_detect_sa,
        auto_smoothing=auto_smoothing,
        is_instrumental=is_instrumental,
        merge_gap_sec=merge_gap_sec,
        raag_override=raag_override,
        confidence_threshold=confidence_threshold,
    )
