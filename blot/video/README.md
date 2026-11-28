# Armenian narrated Blot guide

The published lesson is a 9-minute, 1080p H.264/AAC video, with 16 chapters, Armenian captions, a written transcript, and a player that saves its position in the existing learning progress.

- [Watch the guide](https://areg06.github.io/randomprojects/blot/#video)
- [Download the MP4](https://areg06.github.io/randomprojects/blot/video/blot-guide.mp4)
- [Download Armenian WebVTT captions](https://areg06.github.io/randomprojects/blot/video/blot-guide.hy.vtt)

The voice is **synthetic Armenian narration**, generated locally using Gor (`hy_AM-gor-medium`), davit312 / Piper. No voice model, runtime, API key, or external player is needed to watch it.

## Source and reproducibility

`narration.json` is the authored script and storyboard; `script.md` is its readable counterpart. `player.html`, `video.css` and `video.js` render the illustrations with deterministic progress-based reveals. `synthesize.py` creates the narration, timed captions, chapters and manifest. `render-video.mjs` captures the illustrations and encodes the final video with FFmpeg.

For regeneration you need Python with `piper-tts` and NumPy, the separately downloaded Gor voice and its JSON config, Node with the app's Playwright dependency, Google Chrome, and FFmpeg on PATH. The project was rendered with Piper 1.8.0. Place the voice and matching config together; supply the ONNX file as `--model`.

From the repository root:

```sh
python3 blot/video/synthesize.py --model /path/to/hy_AM-gor-medium.onnx
python3 -m http.server 5190 --bind 127.0.0.1 --directory blot
```

In another terminal:

```sh
node blot/video/render-video.mjs
npm run build
```

The renderer samples deterministic HTML frames at 4 fps and interpolates them to a 24 fps output. It uses AAC narration, audio normalization and MP4 fast-start metadata. Temporary audio and frame caches stay in ignored `video/.cache/`. The final MP4, poster, captions and playback manifest are in `public/video/`; GitHub Pages publishes only those assets, not this production workspace. Rebuilding the site uses the committed video and does not synthesize speech again.

## Credits

- Armenian voice: [Gor model card](https://huggingface.co/rhasspy/piper-voices/blob/main/hy/hy_AM/gor/medium/MODEL_CARD), trained by [davit312](https://huggingface.co/davit312/piper-TTS-Armenian), voice-model license GPL-2.0.
- Local synthesis: [Piper](https://github.com/OHF-Voice/piper1-gpl), runtime license GPL-3.0. The model and runtime are not bundled with the website or video.
- Font: Noto Sans Armenian. Its OFL notice is distributed at `public/licenses/NotoSansArmenian-OFL.txt`.
- Script, diagrams and explanations follow the app's documented **Ուսուցողական բազար բլոտ v1** profile.

`qa-narration.json` records automated audio structure and Armenian ASR spot checks. It is not a claim of human listening review. The final encoded file was also fully decoded with FFmpeg, checked with FFprobe for streams/chapters, and inspected visually at representative chapters.
