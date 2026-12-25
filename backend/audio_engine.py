from dataclasses import dataclass
import librosa
import numpy as np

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
    min_note_duration_sec: float = 0.12,
    use_hpss: bool = False,
) -> list[dict]:
    """Analyze an audio file and return smoothed Hindustani swara notes."""
    sa_hz = TONIC_HZ_MAP.get(sa_tonic, 277.18)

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
        if np.isnan(hz) or not voiced_flag[i] or voiced_probs[i] < 0.75:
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

    return [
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
        for n in raw_notes
        if (n.end_time - n.start_time) >= min_note_duration_sec
    ]