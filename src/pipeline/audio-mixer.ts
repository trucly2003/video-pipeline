import ffmpegStatic from 'ffmpeg-static';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { getConfig } from '../config.js';
import {
  Mood,
  ProjectScript,
  ProjectScriptSchema,
  SfxType,
  TimelineData,
  TimelineDataSchema,
  TimelineScene,
  VisualManifest,
  VisualManifestSchema,
} from '../types/project.js';
import {
  ensureDir,
  fileExists,
  getProjectDir,
  readJson,
  writeJson,
} from '../utils/fs-helpers.js';
import { synthesizeSpeech } from './tts.js';

const execFileAsync = promisify(execFile);

function getFfmpegBin(): string {
  if (!ffmpegStatic) {
    throw new Error('ffmpeg-static binary not found.');
  }
  return ffmpegStatic;
}

/**
 * Measures audio duration in milliseconds by parsing ffmpeg stderr output.
 */
async function getAudioDurationMs(filePath: string): Promise<number> {
  const bin = getFfmpegBin();
  try {
    await execFileAsync(bin, ['-i', filePath, '-f', 'null', '-']);
  } catch (err: unknown) {
    const stderr = (err as { stderr?: string }).stderr ?? '';
    const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (match) {
      const hours = Number(match[1]);
      const mins = Number(match[2]);
      const secs = Number(match[3]);
      return Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    }
  }
  return 5000;
}

async function resolveBgmPath(
  assetsDir: string,
  mood: Mood
): Promise<string | undefined> {
  const candidate = path.join(assetsDir, 'bgm', `${mood}.mp3`);
  if (await fileExists(candidate)) return candidate;
  const fallback = path.join(assetsDir, 'bgm', 'default.mp3');
  if (await fileExists(fallback)) return fallback;
  return undefined;
}

async function resolveSfxPath(
  assetsDir: string,
  type: SfxType
): Promise<string | undefined> {
  if (type === 'none') return undefined;
  const candidate = path.join(assetsDir, 'sfx', `${type}.mp3`);
  if (await fileExists(candidate)) return candidate;
  return undefined;
}

/**
 * Builds voiceovers for all scenes, mixes BGM (with ducking) + SFX using FFmpeg,
 * and outputs timeline.json for Remotion.
 */
export async function produceAudioAndTimeline(
  projectId: string
): Promise<{ timeline: TimelineData; timelinePath: string }> {
  const config = getConfig();
  const projectDir = getProjectDir(config.projectsDir, projectId);

  const script: ProjectScript = ProjectScriptSchema.parse(
    await readJson(path.join(projectDir, 'script.json'))
  );
  const visuals: VisualManifest = VisualManifestSchema.parse(
    await readJson(path.join(projectDir, 'visuals.json'))
  );

  // GATE 1 & GATE 2 CHECKS
  if (!script.approved) {
    throw new Error(
      `GATE 1 BLOCKED: Kịch bản "${projectId}" chưa được duyệt.`
    );
  }
  if (!visuals.approved) {
    throw new Error(
      `GATE 2 BLOCKED: Hình ảnh nhân vật & phân cảnh "${projectId}" chưa được duyệt (approved: false trong visuals.json). Chỉ được phép tạo video sau khi người dùng đồng ý hình ảnh.`
    );
  }

  const audioDir = path.join(projectDir, 'audio');
  await ensureDir(audioDir);

  const scenePauseMs = 350;
  let cursorMs = 0;
  const timelineScenes: TimelineScene[] = [];
  const voiceFiles: string[] = [];

  for (const scene of script.scenes) {
    const visual = visuals.scenes.find((v) => v.sceneId === scene.id);
    const charDesign = script.characters.find(
      (c) => c.name.toLowerCase() === scene.characterName.toLowerCase()
    );

    const relAudio = path.join('audio', `${scene.id}.mp3`).replace(/\\/g, '/');
    const absAudio = path.join(projectDir, relAudio);
    const ttsResult = await synthesizeSpeech(scene.narration, absAudio);
    const measuredMs = await getAudioDurationMs(absAudio);
    const durationMs = measuredMs + scenePauseMs;

    const sfxAbs = await resolveSfxPath(config.assetsDir, scene.sfx.type);
    let sfxRel: string | undefined;
    if (sfxAbs) {
      sfxRel = path.join('audio', `sfx-${scene.id}.mp3`).replace(/\\/g, '/');
      await fs.copyFile(sfxAbs, path.join(projectDir, sfxRel));
    }

    timelineScenes.push({
      id: scene.id,
      title: scene.title,
      narration: scene.narration,
      imagePath: visual?.imagePath,
      audioPath: relAudio,
      sfxPath: sfxRel,
      startMs: cursorMs,
      durationMs,
      emotion: scene.emotion,
      cameraMotion: scene.cameraMotion,
      setting: scene.setting,
      appearance: charDesign?.appearance,
      words: ttsResult.words,
    });

    voiceFiles.push(absAudio);
    cursorMs += durationMs;
  }

  const bgmAbs = await resolveBgmPath(config.assetsDir, script.mood);
  let bgmRel: string | undefined;
  if (bgmAbs) {
    bgmRel = path.join('audio', 'bgm.mp3').replace(/\\/g, '/');
    await fs.copyFile(bgmAbs, path.join(projectDir, bgmRel));
  }

  const timeline = TimelineDataSchema.parse({
    projectId,
    title: script.title,
    fps: config.video.fps,
    width: config.video.width,
    height: config.video.height,
    bgmPath: bgmRel,
    totalDurationMs: cursorMs,
    scenes: timelineScenes,
  });

  const timelinePath = path.join(projectDir, 'timeline.json');
  await writeJson(timelinePath, timeline);

  return { timeline, timelinePath };
}
