#!/usr/bin/env python3
"""Synthesize the authored Armenian script locally; no network/API calls.

Needs piper-tts, numpy, and the separately downloaded hy_AM-gor-medium model.
Only generated audio is distributed, not the model or runtime.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import re
import wave
import numpy as np
from piper import PiperVoice
from piper.config import SynthesisConfig

ROOT = Path(__file__).resolve().parent
RATE = 22050


def split_captions(text: str, limit: int = 136) -> list[str]:
    sentences = re.split(r'(?<=[։.!])\s+', text.strip())
    pieces = []
    for sentence in sentences:
        clauses = re.split(r'(?<=[,՝;])\s+', sentence) if len(sentence) > limit else [sentence]
        current = ''
        for clause in clauses:
            for word in clause.split():
                if current and len(current) + 1 + len(word) > limit:
                    pieces.append(current)
                    current = word
                else:
                    current = f'{current} {word}'.strip()
        if current:
            pieces.append(current)
    return pieces


def wav_read(path: Path) -> bytes:
    with wave.open(str(path), 'rb') as audio:
        if audio.getframerate() != RATE or audio.getnchannels() != 1 or audio.getsampwidth() != 2:
            raise ValueError(f'Unexpected audio format: {path}')
        return audio.readframes(audio.getnframes())


def wav_write(path: Path, data: bytes):
    with wave.open(str(path), 'wb') as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(RATE)
        audio.writeframes(data)


def vtt_time(value: float) -> str:
    ms = round(value * 1000)
    hours, remainder = divmod(ms, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    seconds, milliseconds = divmod(remainder, 1000)
    return f'{hours:02}:{minutes:02}:{seconds:02}.{milliseconds:03}'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', required=True, type=Path)
    parser.add_argument('--length-scale', type=float, default=1.05)
    args = parser.parse_args()
    script = json.loads((ROOT / 'narration.json').read_text())
    cache = ROOT / '.cache'
    (cache / 'audio').mkdir(parents=True, exist_ok=True)
    public = ROOT.parent / 'public' / 'video'
    public.mkdir(parents=True, exist_ok=True)
    voice = PiperVoice.load(str(args.model), config_path=str(args.model) + '.json')
    config = SynthesisConfig(length_scale=args.length_scale, noise_scale=0.667, noise_w_scale=0.8, normalize_audio=True, volume=0.84)
    full = bytearray()
    timeline = []
    captions = []
    for index, scene in enumerate(script['scenes']):
        start = len(full) / (RATE * 2)
        full.extend(bytes(round(RATE * (0.8 if index == 0 else 0.55)) * 2))
        scene_captions = []
        for text in split_captions(scene['narration']):
            digest = hashlib.sha256(f'gor-v1-{args.length_scale}-{text}'.encode()).hexdigest()[:18]
            target = cache / 'audio' / f'{scene["id"]}-{digest}.wav'
            if not target.exists():
                audio = b''.join(chunk.audio_int16_bytes for chunk in voice.synthesize(text, syn_config=config))
                if not audio:
                    raise ValueError(f'TTS produced empty audio for {text}')
                wav_write(target, audio)
            audio = wav_read(target)
            begins = len(full) / (RATE * 2)
            full.extend(audio)
            ends = len(full) / (RATE * 2)
            row = {'start': round(begins, 4), 'end': round(ends, 4), 'text': text}
            captions.append(row)
            scene_captions.append(row)
            full.extend(bytes(round(RATE * 0.12) * 2))
        full.extend(bytes(round(RATE * (1.2 if index == len(script['scenes']) - 1 else 0.65)) * 2))
        end = len(full) / (RATE * 2)
        timeline.append({**scene, 'start': round(start, 4), 'end': round(end, 4), 'duration': round(end - start, 4), 'captions': scene_captions})
        print(json.dumps({'scene': index + 1, 'id': scene['id'], 'seconds': round(end - start, 1)}, ensure_ascii=False), flush=True)
    wav_write(cache / 'narration.wav', bytes(full))
    duration = len(full) / (RATE * 2)
    data = {'version': 1, 'title': script['title'], 'duration': duration, 'scenes': timeline, 'captions': captions, 'sampleRate': RATE, 'voice': 'hy_AM-gor-medium', 'lengthScale': args.length_scale}
    (cache / 'timeline.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    vtt = ['WEBVTT', '', 'NOTE Armenian synthetic narration: Gor / davit312 / Piper.', '']
    for index, row in enumerate(captions):
        vtt.extend([str(index + 1), f'{vtt_time(row["start"])} --> {vtt_time(row["end"])}', row['text'], ''])
    (public / 'blot-guide.hy.vtt').write_text('\n'.join(vtt))
    chapter_data = {'version': 1, 'title': script['title'], 'description': script['description'], 'voiceDisclosure': script['voiceDisclosure'], 'duration': round(duration, 3), 'video': 'blot-guide.mp4', 'poster': 'blot-guide-poster.jpg', 'captions': 'blot-guide.hy.vtt', 'chapters': [{ 'id': scene['id'], 'title': scene['title'], 'kicker': scene['kicker'], 'start': scene['start'], 'end': scene['end'], 'summary': ' '.join(scene['bullets']), 'transcript': scene['narration'], 'lessonLink': scene.get('lessonLink') } for scene in timeline], 'credits': { 'voiceModel': 'Gor · hy_AM-gor-medium · davit312 / Piper', 'voiceModelUrl': 'https://huggingface.co/rhasspy/piper-voices/blob/main/hy/hy_AM/gor/medium/MODEL_CARD', 'license': 'Voice model GPL-2.0; Piper runtime GPL-3.0. Only independently authored synthesized narration is included; model and runtime are not bundled.' }}
    (public / 'blot-guide.json').write_text(json.dumps(chapter_data, ensure_ascii=False, indent=2))
    metadata = [';FFMETADATA1', 'title=Բլոտի դպրոց — խաղը հայերեն բացատրությամբ', 'artist=Բլոտի դպրոց', 'comment=Armenian synthetic narration: Gor (davit312 / Piper).']
    for scene in timeline:
        safe_title = scene['title'].replace('=', '\\=').replace(';', '\\;').replace('#', '\\#').replace('\n', ' ')
        metadata.extend(['[CHAPTER]', 'TIMEBASE=1/1000', f'START={round(scene["start"] * 1000)}', f'END={round(scene["end"] * 1000)}', f'title={safe_title}'])
    (cache / 'chapters.ffmetadata').write_text('\n'.join(metadata) + '\n')
    samples = np.frombuffer(bytes(full), dtype=np.int16).astype(np.float32) / 32768
    print(json.dumps({'duration': round(duration, 2), 'minutes': round(duration / 60, 2), 'captions': len(captions), 'peak': round(float(np.max(np.abs(samples))), 4), 'rms': round(float(np.sqrt(np.mean(samples ** 2))), 4)}, ensure_ascii=False), flush=True)

if __name__ == '__main__':
    main()
