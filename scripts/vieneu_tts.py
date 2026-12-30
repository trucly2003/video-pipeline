"""Generate Vietnamese voiceovers using VieNeu-TTS (on-device) with validation and caching."""
import hashlib
import json
import sys
import wave
from pathlib import Path
from vieneu import Vieneu


def get_wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return round(wf.getnframes() / float(wf.getframerate()), 3)


def text_hash(text: str, voice_name: str = "") -> str:
    return hashlib.sha256(f"{voice_name}::{text}".encode("utf-8")).hexdigest()[:16]


def validate_lines(raw: object) -> list[dict[str, str]]:
    if not isinstance(raw, list) or not raw:
        raise ValueError("lines.json must be a non-empty JSON array.")
    seen: set[str] = set()
    validated: list[dict[str, str]] = []
    for idx, item in enumerate(raw):
        if not isinstance(item, dict):
            raise ValueError(f"lines[{idx}] must be an object.")
        line_id = str(item.get("id", "")).strip()
        text = str(item.get("text", "")).strip()
        voice = str(item.get("voice", "")).strip()
        if not line_id or not text:
            raise ValueError(f"lines[{idx}] requires non-empty 'id' and 'text'.")
        if line_id in seen:
            raise ValueError(f"Duplicate line id: '{line_id}'.")
        seen.add(line_id)
        validated.append({"id": line_id, "text": text, "voice": voice})
    return validated


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: python vieneu_tts.py <lines.json> <out_dir> [--voice <name>] [--force]")
        sys.exit(1)

    lines_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    extra = sys.argv[3:]
    force = "--force" in extra
    voice_name = ""
    if "--voice" in extra:
        vi = extra.index("--voice")
        if vi + 1 < len(extra):
            voice_name = extra[vi + 1]
    out_dir.mkdir(parents=True, exist_ok=True)

    lines = validate_lines(json.loads(lines_path.read_text(encoding="utf-8")))

    cache_path = out_dir / ".cache.json"
    cache: dict[str, str] = (
        json.loads(cache_path.read_text(encoding="utf-8"))
        if cache_path.exists() and not force
        else {}
    )
    dur_path = out_dir / "dur.json"
    durs: dict[str, float] = {}
    tts: Vieneu | None = None
    voice_cache: dict[str, object] = {}

    for item in lines:
        line_id = item["id"]
        text = item["text"]
        line_voice = item["voice"] or voice_name
        h = text_hash(text, line_voice)
        out_wav = out_dir / f"{line_id}.wav"

        if not force and out_wav.exists() and cache.get(line_id) == h:
            durs[line_id] = get_wav_duration(out_wav)
            print(f"Cached {line_id} ({durs[line_id]}s)")
            continue

        if tts is None:
            tts = Vieneu()

        voice_data = None
        if line_voice:
            if line_voice not in voice_cache:
                voice_cache[line_voice] = tts.get_preset_voice(line_voice)
            voice_data = voice_cache[line_voice]

        print(f"Synthesizing {line_id} ({line_voice or 'default'}): {text[:50]}...")
        audio = tts.infer(text=text, voice=voice_data) if voice_data is not None else tts.infer(text=text)
        if audio is None or len(audio) == 0:
            raise RuntimeError(f"VieNeu returned empty audio for '{line_id}'.")
        tts.save(audio, str(out_wav))
        durs[line_id] = get_wav_duration(out_wav)
        cache[line_id] = h

        # Save incrementally so partial progress is preserved on failure
        dur_path.write_text(
            json.dumps(durs, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        cache_path.write_text(
            json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    dur_path.write_text(
        json.dumps(durs, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    cache_path.write_text(
        json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Done! {len(durs)} VieNeu voice files ready in {out_dir}")


if __name__ == "__main__":
    main()
