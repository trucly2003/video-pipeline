---
name: visual-director
description: Build the 9:16 lemo-opuscar scene with sharp rendering and TikTok safe-zone Vietnamese typography, render preview stills with still.mjs, and pause at Gate 2 for user approval.
---

# Visual Director Skill (Gate 2)

## Precondition
- `lemo-opuscar/films/<projectId>/meta.json` MUST exist with `"gate1Approved": true`.

## Steps
1. Build `lemo-opuscar/films/<projectId>/` (`index.html`, `main.js`, `story.js`, `ui.js`, scene modules) following `styles/<style>/STYLE.md`:
   - Canvas size: **1080x1920 (9:16)**.
   - **Sharpness:** Disable heavy blur/DOF passes (`post.dof.maxCoc = 0; post.dof.tiltAmt = 0;` in `hd-2d`) unless the user explicitly asks for tilt-shift blur.
   - **Vietnamese Typography & Offline Safety:** No external Google Fonts `<link>` in `index.html`; use `"Segoe UI", system-ui, sans-serif` on Canvas so Vietnamese diacritics never split.
   - **TikTok Safe-Zone:** Keep titles/chapter cards below `y = 150px` and subtitles/dialogue boxes above `H - 260px` with `>= 72px` horizontal padding.
2. Render at least **3 representative preview stills** (opening/scene shot, subtitle shot, dialogue/climax shot) via `core/render/still.mjs`:
   ```powershell
   $chrome = (Get-ChildItem "node_modules\.remotion\chrome-headless-shell" -Recurse -Filter "chrome-headless-shell.exe" | Select-Object -First 1).FullName
   $env:PLAYWRIGHT_CHROME = $chrome
   cd lemo-opuscar
   node core/render/still.mjs films/<projectId> <t1> <t2> <t3> --size 1080x1920 --out films/<projectId>/out
   ```
3. Inspect all rendered `.jpg` stills with `read_file` to verify sharpness, lighting, safe-zone, and Vietnamese text.
4. **MANDATORY GATE 2:** Present the preview stills to the user and **STOP**.
   - Do **NOT** run `audio-producer` or `video-renderer` until the user explicitly approves.
   - Upon approval, set `"gate2Approved": true` in `meta.json`.
