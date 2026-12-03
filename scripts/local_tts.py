import argparse
import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    edge_tts = None

try:
    from mutagen.mp3 import MP3
except ImportError:
    MP3 = None


def build_proportional_words(text: str, duration_sec: float | None = None) -> tuple[list[dict], float]:
    tokens = [tok for tok in text.strip().split() if tok]
    if not tokens:
        return [], 3.0

    if duration_sec is not None and duration_sec > 0.2:
        usable = max(0.5, duration_sec - 0.15)
        step = usable / len(tokens)
        words = [
            {
                "word": tok,
                "startSec": round(i * step, 3),
                "endSec": round((i + 0.9) * step, 3),
            }
            for i, tok in enumerate(tokens)
        ]
        return words, round(duration_sec, 3)

    step = 1.0 / 2.8
    words = [
        {
            "word": tok,
            "startSec": round(i * step, 3),
            "endSec": round((i + 0.92) * step, 3),
        }
        for i, tok in enumerate(tokens)
    ]
    total_dur = max(3.0, round(words[-1]["endSec"] + 0.6, 3))
    return words, total_dur


async def synthesize_edge_tts(text: str, voice: str, rate: str, out_audio: Path) -> list[dict]:
    if edge_tts is None:
        raise RuntimeError("edge-tts package is not installed")

    communicate = edge_tts.Communicate(text, voice=voice, rate=rate, boundary="WordBoundary")
    audio_chunks: bytearray = bytearray()
    words: list[dict] = []

    async for chunk in communicate.stream():
        chunk_type = chunk.get("type")
        if chunk_type == "audio":
            data = chunk.get("data")
            if data:
                audio_chunks.extend(data)
        elif chunk_type == "WordBoundary":
            word_text = str(chunk.get("text", "")).strip()
            if not word_text:
                continue
            offset = int(chunk.get("offset", 0))
            duration = int(chunk.get("duration", 0))
            start_sec = round(offset / 1e7, 3)
            end_sec = round((offset + duration) / 1e7, 3)
            words.append({"word": word_text, "startSec": start_sec, "endSec": end_sec})

    if not audio_chunks:
        raise RuntimeError("edge-tts returned empty audio stream")

    out_audio.write_bytes(bytes(audio_chunks))
    return words


def generate_silent_mp3(out_audio: Path, duration_sec: float) -> None:
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=mono",
        "-t",
        f"{duration_sec:.2f}",
        "-q:a",
        "9",
        str(out_audio),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not out_audio.exists() or out_audio.stat().st_size == 0:
        raise RuntimeError(f"ffmpeg silent fallback failed: {proc.stderr.strip()}")


def get_mp3_duration(out_audio: Path) -> float | None:
    if MP3 is None or not out_audio.exists():
        return None
    try:
        info = MP3(str(out_audio)).info
        return float(info.length)
    except Exception:
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Local dev TTS generator (Sens Labs)")
    parser.add_argument("--text-file", required=True)
    parser.add_argument("--out-audio", required=True)
    parser.add_argument("--out-timings", required=True)
    parser.add_argument("--voice", default="pt-BR-AntonioNeural")
    parser.add_argument("--rate", default="+0%")
    args = parser.parse_args()

    text = Path(args.text_file).read_text(encoding="utf-8").strip()
    if not text:
        print("[local_tts] ERROR: empty input text", file=sys.stderr)
        return 1

    out_audio = Path(args.out_audio)
    out_timings = Path(args.out_timings)
    out_audio.parent.mkdir(parents=True, exist_ok=True)
    out_timings.parent.mkdir(parents=True, exist_ok=True)

    engine = "edge-tts"
    words: list[dict] = []
    duration_sec = 0.0

    try:
        words = asyncio.run(synthesize_edge_tts(text, args.voice, args.rate, out_audio))
        mp3_dur = get_mp3_duration(out_audio)
        if not words:
            words, duration_sec = build_proportional_words(text, mp3_dur)
        else:
            last_end = words[-1]["endSec"]
            duration_sec = round(mp3_dur if mp3_dur and mp3_dur > last_end else last_end + 0.5, 3)
    except Exception as exc:
        engine = "silent-fallback"
        print(f"[local_tts] WARN: edge-tts unavailable ({exc}); generating silent fallback MP3", file=sys.stderr)
        words, duration_sec = build_proportional_words(text, None)
        try:
            generate_silent_mp3(out_audio, duration_sec)
        except Exception as ff_exc:
            print(f"[local_tts] ERROR: {ff_exc}", file=sys.stderr)
            return 1

    payload = {
        "fullText": text,
        "durationSec": duration_sec,
        "alignment": {
            "characters": [],
            "character_start_times_seconds": [],
            "character_end_times_seconds": [],
        },
        "words": words,
        "engine": engine,
    }
    out_timings.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    os.makedirs(out_audio.parent, exist_ok=True)
    print(f"[local_tts] OK engine={engine} words={len(words)} duration={duration_sec}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
