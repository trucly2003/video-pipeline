import { generateVisuals } from '../pipeline/image-generator.js';

const [, , projectId] = process.argv;

if (!projectId) {
  console.error('Usage: npm run pipeline:visuals -- <projectId>');
  process.exit(1);
}

const result = await generateVisuals(projectId);
console.log(`✅ Visuals generated (${result.manifest.characters.length} characters, ${result.manifest.scenes.length} scenes)`);
console.log(`🛑 GATE 2: Hãy kiểm tra ảnh nhân vật & phân cảnh, sau đó đặt "approved": true trong ${result.manifestPath} trước khi tạo video.`);
