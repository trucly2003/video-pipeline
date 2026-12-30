import { generateScript } from '../pipeline/scriptwriter.js';

const [, , projectId, ...topicParts] = process.argv;
const topic = topicParts.join(' ').trim();

if (!projectId || !topic) {
  console.error('Usage: npm run pipeline:script -- <projectId> "<topic>"');
  process.exit(1);
}

const result = await generateScript(projectId, topic);
console.log(`✅ Script generated at: ${result.scriptMdPath}`);
console.log(`🛑 GATE 1: Hãy đọc và duyệt ý tưởng/kịch bản, sau đó đặt "approved": true trong ${result.scriptJsonPath}`);
