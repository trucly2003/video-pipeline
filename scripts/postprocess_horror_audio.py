"""Slow & deepen VieNeu-TTS voices and synthesize a ducked horror/suspense music bed."""
import json
import subprocess
import sys
import wave
from pathlib import Path
import numpy as np
from scipy.io import wavfile

SR = 48000


def get_wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return round(wf.getnframes() / float(wf.getframerate()), 3)


def slow_and_deepen_wav(ffmpeg_bin: str, src: Path, dst: Path) -> float:
    # Keep Thiện Minh's natural timbre while gently slowing tempo to 0.92x for suspense
    subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-af",
            "atempo=0.92",
            "-ar",
            str(SR),
            "-ac",
            "1",
            str(dst),
        ],
        check=True,
    )
    return get_wav_duration(dst)


def synth_music(total_sec: float, vo_spans: list[tuple[float, float]], mood: str = "horror") -> np.ndarray:
    n_samples = int(total_sec * SR)
    t = np.linspace(0, total_sec, n_samples, endpoint=False)

    mood_cfg = {
        "horror": {
            "pad": [73.42, 110.00, 174.61],
            "melody": [293.66, 349.23, 440.00, 466.16, 440.00, 392.00, 329.63, 293.66],
            "step": 1.6,
            "decay": 2.1,
        },
        "warm": {
            "pad": [130.81, 196.00, 261.63],
            "melody": [261.63, 329.63, 392.00, 493.88, 440.00, 392.00, 329.63, 293.66],
            "step": 1.1,
            "decay": 2.6,
        },
        "happy": {
            "pad": [196.00, 246.94, 293.66],
            "melody": [392.00, 493.88, 587.33, 659.25, 587.33, 493.88, 440.00, 392.00],
            "step": 0.75,
            "decay": 3.2,
        },
        "inspiring": {
            "pad": [174.61, 220.00, 261.63],
            "melody": [349.23, 440.00, 523.25, 659.25, 587.33, 523.25, 440.00, 392.00],
            "step": 1.0,
            "decay": 2.4,
        },
    }
    cfg = mood_cfg.get(mood, mood_cfg["horror"])

    p0, p1, p2 = cfg["pad"]
    pad = (
        0.35 * np.sin(2 * np.pi * p0 * t)
        + 0.25 * np.sin(2 * np.pi * p1 * t)
        + 0.15 * np.sin(2 * np.pi * p2 * t + 0.3 * np.sin(2 * np.pi * 0.2 * t))
    )
    pad *= 0.12

    melody = cfg["melody"]
    notes_layer = np.zeros(n_samples, dtype=np.float64)
    step = cfg["step"]
    idx = 0
    cur = 0.5
    while cur < total_sec - 1.0:
        freq = melody[idx % len(melody)]
        start_i = int(cur * SR)
        dur_i = int(2.6 * SR)
        end_i = min(n_samples, start_i + dur_i)
        nt = np.arange(end_i - start_i) / SR
        env = np.exp(-nt * cfg["decay"]) * (1.0 - np.exp(-nt * 60.0))
        tone = (
            0.7 * np.sin(2 * np.pi * freq * nt)
            + 0.25 * np.sin(2 * np.pi * freq * 2.0 * nt) * np.exp(-nt * 3.5)
        )
        notes_layer[start_i:end_i] += 0.16 * env * tone
        cur += step
        idx += 1

    music = pad + notes_layer

    # 3. Auto-duck music by ~9 dB (0.35x) during active voice lines with smooth fades
    gain = np.ones(n_samples, dtype=np.float64)
    fade_s = int(0.25 * SR)
    for vs, ve in vo_spans:
        s_i = max(0, int(vs * SR))
        e_i = min(n_samples, int(ve * SR))
        gain[s_i:e_i] = np.minimum(gain[s_i:e_i], 0.35)
        # Smooth ramp down before voice
        rs = max(0, s_i - fade_s)
        if s_i > rs:
            ramp = np.linspace(1.0, 0.35, s_i - rs)
            gain[rs:s_i] = np.minimum(gain[rs:s_i], ramp)
        # Smooth ramp up after voice
        re = min(n_samples, e_i + fade_s)
        if re > e_i:
            ramp = np.linspace(0.35, 1.0, re - e_i)
            gain[e_i:re] = np.minimum(gain[e_i:re], ramp)

    # Fade in / fade out at video ends
    fi = int(1.5 * SR)
    fo = int(2.5 * SR)
    music[:fi] *= np.linspace(0.0, 1.0, fi)
    music[-fo:] *= np.linspace(1.0, 0.0, fo)

    return music * gain


def main() -> None:
    film_dir = Path(sys.argv[1])
    ffmpeg_bin = sys.argv[2]
    mood = "horror"
    if "--mood" in sys.argv[3:]:
        mi = sys.argv.index("--mood")
        if mi + 1 < len(sys.argv):
            mood = sys.argv[mi + 1]

    lines = json.loads((film_dir / "lines.json").read_text(encoding="utf-8"))
    voices_dir = film_dir / "voices"
    raw_dir = film_dir / "voices_raw"
    raw_dir.mkdir(exist_ok=True)

    durs: dict[str, float] = {}
    for item in lines:
        lid = item["id"]
        wav_path = voices_dir / f"{lid}.wav"
        raw_backup = raw_dir / f"{lid}.wav"
        if not raw_backup.exists():
            raw_backup.write_bytes(wav_path.read_bytes())
        durs[lid] = slow_and_deepen_wav(ffmpeg_bin, raw_backup, wav_path)

    (voices_dir / "dur.json").write_text(
        json.dumps(durs, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # Compute deterministic VO start times with >= 0.6s gap
    cursor = 0.6
    vo_times: dict[str, float] = {}
    vo_spans: list[tuple[float, float]] = []
    for item in lines:
        lid = item["id"]
        vo_times[lid] = round(cursor, 2)
        vo_spans.append((cursor, cursor + durs[lid]))
        cursor += durs[lid] + 0.65

    total_sec = round(cursor + 1.5, 2)
    music = synth_music(total_sec, vo_spans, mood=mood)

    # Mix voice tracks + ducked music
    mix = music.copy()
    for item in lines:
        lid = item["id"]
        _, data = wavfile.read(str(voices_dir / f"{lid}.wav"))
        v = data.astype(np.float64) / 32768.0
        s_i = int(vo_times[lid] * SR)
        e_i = min(len(mix), s_i + len(v))
        mix[s_i:e_i] += 0.95 * v[: e_i - s_i]

    mix = np.tanh(mix * 0.95)
    pcm = (np.clip(mix, -1.0, 1.0) * 32767.0).astype(np.int16)
    wavfile.write(str(film_dir / "mix.wav"), SR, pcm)

    print(json.dumps({"total_sec": total_sec, "vo_times": vo_times, "durs": durs}, indent=2))


if __name__ == "__main__":
    main()
