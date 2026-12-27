from dataclasses import dataclass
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
            return f"{base}\u0307"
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


def _analyze_with_pyin(
    file_path: str,
    sa_tonic: str = "C#",
    min_note_duration_sec: float = 0.12,
    use_hpss: bool = False,
    auto_detect_sa: bool = True,
    merge_gap_sec: float = 0.10,
) -> tuple[str, list[dict]]:
    """Fallback analyzer using librosa.pyin."""
    y, sr = librosa.load(file_path, sr=22050, mono=True)
    if use_hpss:
        y, _ = librosa.effects.hpss(y)

    f0, voiced_flag, voiced_probs = librosa.pyin(
        y,
        fmin=librosa.note_to_hz("C2"),
        fmax=librosa.note_to_hz("C6"),
        sr=sr,
        frame_length=2048,
        hop_length=512,
    )
    times = librosa.times_like(f0, sr=sr, hop_length=512)

    if auto_detect_sa:
        detected_tonic, sa_hz = detect_sa(f0, voiced_flag, voiced_probs)
    else:
        detected_tonic = sa_tonic
        sa_hz = TONIC_HZ_MAP.get(sa_tonic, 277.18)

    raw_notes: list[SwaraNote] = []
    current_key = None
    current_start = 0.0
    current_hz_values: list[float] = []

    def flush(end_t: float):
        nonlocal current_key, current_hz_values
        if current_key is not None and current_hz_values:
            semitone_idx, octave = current_key
            raw_notes.append(
                SwaraNote(
                    swara_roman=format_swara(SWARA_ROMAN[semitone_idx], octave, "roman"),
                    swara_devanagari=format_swara(SWARA_DEVANAGARI[semitone_idx], octave, "devanagari"),
                    octave=octave,
                    start_time=round(current_start, 2),
                    end_time=round(end_t, 2),
                    avg_hz=round(float(np.mean(current_hz_values)), 1),
                )
            )
        current_key = None
        current_hz_values = []

    for i, hz in enumerate(f0):
        t = float(times[i])
        if np.isnan(hz) or not voiced_flag[i] or voiced_probs[i] < 0.60:
            flush(t)
            continue

        key = hz_to_swara(hz, sa_hz)
        if key != current_key:
            flush(t)
            current_key = key
            current_start = t
            current_hz_values = [float(hz)]
        else:
            current_hz_values.append(float(hz))

    if len(times) > 0:
        flush(float(times[-1]))

    filtered = [n for n in raw_notes if (n.end_time - n.start_time) >= min_note_duration_sec]

    # Merge consecutive identical swaras separated only by a tiny glitch gap (< merge_gap_sec)
    merged: list[SwaraNote] = []
    for n in filtered:
        if (
            merged
            and merged[-1].swara_roman == n.swara_roman
            and (n.start_time - merged[-1].end_time) < merge_gap_sec
        ):
            merged[-1].end_time = n.end_time
            merged[-1].avg_hz = round((merged[-1].avg_hz + n.avg_hz) / 2.0, 1)
        else:
            merged.append(n)

    notes = [
        {
            "swara": n.swara_roman,
            "swaraDevanagari": n.swara_devanagari,
            "octave": n.octave,
            "startTime": n.start_time,
            "endTime": n.end_time,
            "duration": round(n.end_time - n.start_time, 2),
            "avgHz": n.avg_hz,
            "cents": int(round((1200.0 * np.log2(n.avg_hz / sa_hz)) % 100 - 50)) if n.avg_hz > 0 else 0,
        }
        for n in merged
    ]
    return detected_tonic, notes


def analyze_audio(
    file_path: str,
    sa_tonic: str = "C#",
    min_note_duration_sec: float = 0.12,
    use_hpss: bool = False,
    auto_detect_sa: bool = True,
    merge_gap_sec: float = 0.10,
) -> tuple[str, list[dict]]:
    """
    Analyze an audio file using SwiftF0 (+ compiam tonic ID when installed),
    falling back seamlessly to librosa.pyin on any import or runtime error.
    """
    try:
        from hindustani_pitch import analyze_with_swiftf0

        return analyze_with_swiftf0(
            file_path=file_path,
            sa_tonic=sa_tonic,
            min_note_duration_sec=min_note_duration_sec,
            auto_detect_sa=auto_detect_sa,
        )
    except Exception as e:
        print(f"[SwiftF0 fallback to pyin]: {e}")
        return _analyze_with_pyin(
            file_path=file_path,
            sa_tonic=sa_tonic,
            min_note_duration_sec=min_note_duration_sec,
            use_hpss=use_hpss,
            auto_detect_sa=auto_detect_sa,
            merge_gap_sec=merge_gap_sec,
        )