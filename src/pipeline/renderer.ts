import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import path from 'node:path';
import { getConfig } from '../config.js';
import { TimelineData, TimelineDataSchema } from '../types/project.js';
import { getProjectDir, readJson } from '../utils/fs-helpers.js';

export async function renderProjectVideo(
  projectId: string
): Promise<{ outputPath: string }> {
  const config = getConfig();
  const projectDir = getProjectDir(config.projectsDir, projectId);
  const timelinePath = path.join(projectDir, 'timeline.json');
  const timeline: TimelineData = TimelineDataSchema.parse(
    await readJson(timelinePath)
  );

  const entryPoint = path.join(config.rootDir, 'src', 'remotion', 'index.ts');
  const bundleLocation = await bundle({
    entryPoint,
    publicDir: projectDir,
  });

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: 'TikTokCartoon',
    inputProps: { timeline },
  });

  const outputPath = path.join(projectDir, 'output.mp4');
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'h264',
    outputLocation: outputPath,
    inputProps: { timeline },
    concurrency: 4,
  });

  return { outputPath };
}
