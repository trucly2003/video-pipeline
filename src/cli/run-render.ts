import { renderProjectVideo } from '../pipeline/renderer.js';

const [, , projectId] = process.argv;

if (!projectId) {
  console.error('Usage: npm run pipeline:render -- <projectId>');
  process.exit(1);
}

const result = await renderProjectVideo(projectId);
console.log(`🎬 Video rendered successfully: ${result.outputPath}`);
