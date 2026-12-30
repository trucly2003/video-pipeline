---
name: scriptwriter
description: Brainstorm a relatable 9:16 Vietnamese animated story, choose a lemo-opuscar style, write lines.json and meta.json, and pause at Gate 1 for user approval.
---

# Scriptwriter Skill (Gate 1)

## Purpose
Create a structured 9:16 Vietnamese story for `lemo-opuscar` + `VieNeu-TTS` with an explicit Gate 1 checkpoint.

## Steps
1. Confirm topic, target duration (default ~120–150s), `lemo-opuscar` style (e.g. `scifi-toon`, `hd-2d`, `midcentury-toon`), and kebab-case `projectId`.
2. If the topic involves a real place or urban legend (e.g. Thuận Kiều Plaza, Đèo Hải Vân), gather real-world facts, dates, and local anecdotes first (`search_web` or Gemini Google Search grounding).
3. Structure the story with a **3-second hook** (striking question, real landmark, or eerie detail in line 1), witness dialogue lines (`isDialogue: true` with distinct character voices), and a chilling/memorable twist ending.
4. Create `lemo-opuscar/films/<projectId>/`:
   - `lines.json`: Array of `{ "id": "n1", "text": "..." }` (unique `id`, non-empty Vietnamese text, short sentences <= 25 words for clean 9:16 subtitle wrapping).
   - `script.md`: Human-readable summary (title, characters, scene-by-scene narration/dialogue).
   - `meta.json`:
     ```json
     {
       "projectId": "<projectId>",
       "style": "<style-slug>",
       "fps": 24,
       "size": "1080x1920",
       "gate1Approved": false,
       "gate2Approved": false
     }
     ```
3. **MANDATORY GATE 1:** Present the idea summary, character list, and Vietnamese lines to the user and **STOP**.
   - Do **NOT** proceed to `visual-director` until the user explicitly approves.
   - Upon approval, set `"gate1Approved": true` in `meta.json`.
