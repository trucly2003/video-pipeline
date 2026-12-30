import { GoogleGenAI } from '@google/genai';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getConfig } from '../config.js';
import {
  ProjectScript,
  ProjectScriptSchema,
  VisualManifest,
  VisualManifestSchema,
} from '../types/project.js';
import {
  ensureDir,
  getProjectDir,
  readJson,
  writeJson,
} from '../utils/fs-helpers.js';

async function generateImageWithGemini(
  prompt: string,
  outputPath: string,
  aspectRatio: '9:16' | '1:1'
): Promise<void> {
  const config = getConfig();
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  const response = await ai.models.generateImages({
    model: 'imagen-3.0-generate-002',
    prompt,
    config: {
      numberOfImages: 1,
      aspectRatio,
      outputMimeType: 'image/png',
    },
  });

  const base64 = response.generatedImages?.[0]?.image?.imageBytes;
  if (!base64) {
    throw new Error(`Imagen returned no image for prompt: ${prompt}`);
  }
  await ensureDir(path.dirname(outputPath));
  await fs.writeFile(outputPath, Buffer.from(base64, 'base64'));
}

async function generateImageWithFal(
  prompt: string,
  outputPath: string,
  aspectRatio: '9:16' | '1:1'
): Promise<void> {
  const config = getConfig();
  if (!config.falKey) {
    throw new Error('Missing FAL_KEY in .env');
  }

  const imageSize = aspectRatio === '9:16' ? 'portrait_16_9' : 'square_hd';
  const res = await fetch('https://fal.run/fal-ai/flux/schnell', {
    method: 'POST',
    headers: {
      Authorization: `Key ${config.falKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image_size: imageSize,
      num_images: 1,
    }),
  });

  if (!res.ok) {
    throw new Error(`Fal.ai error (${res.status}): ${await res.text()}`);
  }

  const data = (await res.json()) as { images?: Array<{ url: string }> };
  const imageUrl = data.images?.[0]?.url;
  if (!imageUrl) {
    throw new Error('Fal.ai returned no image URL.');
  }

  const imgRes = await fetch(imageUrl);
  const buffer = Buffer.from(await imgRes.arrayBuffer());
  await ensureDir(path.dirname(outputPath));
  await fs.writeFile(outputPath, buffer);
}

export async function generateVisuals(
  projectId: string
): Promise<{ manifest: VisualManifest; manifestPath: string }> {
  const config = getConfig();
  const projectDir = getProjectDir(config.projectsDir, projectId);
  const scriptPath = path.join(projectDir, 'script.json');
  const script: ProjectScript = ProjectScriptSchema.parse(
    await readJson(scriptPath)
  );

  // GATE 1 CHECK
  if (!script.approved) {
    throw new Error(
      `GATE 1 BLOCKED: Kịch bản "${projectId}" chưa được duyệt (approved: false trong script.json). Hãy cho người dùng duyệt ý tưởng & kịch bản trước.`
    );
  }

  const hasAiImageKey =
    (config.imageProvider === 'fal' && Boolean(config.falKey)) ||
    (config.imageProvider === 'gemini' && Boolean(config.geminiApiKey));

  const characterAssets: VisualManifest['characters'] = [];
  const sceneAssets: VisualManifest['scenes'] = [];

  if (hasAiImageKey) {
    const generateFn =
      config.imageProvider === 'fal'
        ? generateImageWithFal
        : generateImageWithGemini;

    for (const char of script.characters) {
      const relPath = path.join('characters', `${char.id}.png`);
      const absPath = path.join(projectDir, relPath);
      const fullPrompt = `${script.artStylePrompt}. Character portrait, ${char.visualPrompt}.`;
      await generateFn(fullPrompt, absPath, '1:1');
      characterAssets.push({
        id: char.id,
        name: char.name,
        imagePath: relPath.replace(/\\/g, '/'),
      });
    }

    for (const scene of script.scenes) {
      const relPath = path.join('scenes', `${scene.id}.png`);
      const absPath = path.join(projectDir, relPath);
      const fullPrompt = `${script.artStylePrompt}. ${scene.visualPrompt}. Character ${scene.characterName} looking ${scene.emotion}. Vertical 9:16 framing.`;
      await generateFn(fullPrompt, absPath, '9:16');
      sceneAssets.push({
        sceneId: scene.id,
        imagePath: relPath.replace(/\\/g, '/'),
      });
    }
  } else {
    // Render crisp 2D vector character previews directly with Remotion
    const entryPoint = path.join(config.rootDir, 'src', 'remotion', 'index.ts');
    const bundleLocation = await bundle({ entryPoint });

    for (const char of script.characters) {
      const relPath = path.join('characters', `${char.id}.png`);
      const absPath = path.join(projectDir, relPath);
      await ensureDir(path.dirname(absPath));
      const inputProps = { name: char.name, appearance: char.appearance };
      const composition = await selectComposition({
        serveUrl: bundleLocation,
        id: 'CharacterPreview',
        inputProps,
      });
      await renderStill({
        composition,
        serveUrl: bundleLocation,
        output: absPath,
        inputProps,
      });
      characterAssets.push({
        id: char.id,
        name: char.name,
        imagePath: relPath.replace(/\\/g, '/'),
      });
    }

    for (const scene of script.scenes) {
      sceneAssets.push({
        sceneId: scene.id,
        imagePath: `scenes/${scene.id}.vector.png`,
      });
    }
  }

  const manifest = VisualManifestSchema.parse({
    characters: characterAssets,
    scenes: sceneAssets,
    approved: false,
  });

  const manifestPath = path.join(projectDir, 'visuals.json');
  await writeJson(manifestPath, manifest);

  return { manifest, manifestPath };
}
