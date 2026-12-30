---
name: audio-producer
description: Synthesize Vietnamese voiceovers on-device using VieNeu-TTS (.venv) from lines.json, measure durations into dur.json, and deterministically sync story.js and ui.js FADES without overlaps.
---

# Audio Producer Skill

## Precondition
- `lemo-opuscar/films/<projectId>/meta.json` MUST have `"gate1Approved": true` AND `"gate2Approved": true`.

## Steps
1. Validate `lines.json` (non-empty, unique `id`s) and synthesize Vietnamese `.wav` files + `voices/dur.json` using **VieNeu-TTS** (e.g. storytelling voice `"Thiện Minh"`):
   ```powershell
   .venv\Scripts\python.exe scripts\vieneu_tts.py lemo-opuscar\films\<projectId>\lines.json lemo-opuscar\films\<projectId>\voices --voice "Thiện Minh"
   ```
2. Read `voices/dur.json` and update `story.js`:
   - Enforce a **minimum 0.45s gap** between consecutive `VO` lines (`VO[i+1].t >= VO[i].t + dur[VO[i].id] + 0.45`).
   - Align `SHOTS` boundaries and `ui.js` `FADES` array to match so no subtitle, dialogue box, or fade-to-black overlaps active speech.
   - Ensure `DUR >= lastVo.t + dur[lastVo.id] + 1.5` (plus end-card hold) so audio is never truncated.
3. Proceed to `video-renderer`.
