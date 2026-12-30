---
name: video-renderer
description: Render the 9:16 lemo-opuscar film via Playwright + FFmpeg (--fps 24 --workers 2) and mux with VieNeu-TTS voiceovers normalized to -14 LUFS.
---

# Video Renderer Skill

## Precondition
- `meta.json` has `"gate1Approved": true` and `"gate2Approved": true`.
- `voices/*.wav`, `voices/dur.json`, and synced `story.js` exist.

## Steps
1. Remove any stale `out/video_raw.mp4.lock` if no render is active, then render frames with resource-friendly defaults (`--fps 24 --workers 2 --size 1080x1920`):
   ```powershell
   $ffDir = Split-Path (node -e "console.log(require('ffmpeg-static'))")
   $env:PATH = "$ffDir;$env:PATH"
   $env:PLAYWRIGHT_CHROME = (Get-ChildItem "node_modules\.remotion\chrome-headless-shell" -Recurse -Filter "chrome-headless-shell.exe" | Select-Object -First 1).FullName
   cd lemo-opuscar
   node core/render/video.mjs films/<projectId> --fps 24 --workers 2 --size 1080x1920 --out films/<projectId>/out/video_raw.mp4
   ```
2. Verify `video_raw.mp4` duration is `>=` the end timestamp of the last `VO` line (`VO.t + dur`).
3. Mux `video_raw.mp4` with all `voices/*.wav` files delayed to their exact `VO` timestamps (`adelay` in ms + `amix=inputs=N:duration=longest:normalize=0` + `loudnorm=I=-14:TP=-1.5:LRA=11`) using `ffmpeg-static` into `films/<projectId>/out/<projectId>.mp4`.
4. Once `<projectId>.mp4` is verified non-empty, remove intermediate `video_raw.mp4` to save disk space and report the final `.mp4` path, resolution, duration, and file size.
