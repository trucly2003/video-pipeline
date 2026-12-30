import { produceAudioAndTimeline } from '../pipeline/audio-mixer.js';

const [, , projectId] = process.argv;

if (!projectId) {
  console.error('Usage: npm run pipeline:audio -- <projectId>');
  process.exit(1);
}

produceAudioAndTimeline(projectId)
  .then((result) => {
    console.log(
      `✅ Audio & timeline generated: ${result.timelinePath} (${Math.round(result.timeline.totalDurationMs / 1000)}s)`
    );
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Audio generation failed:', err);
    process.exit(1);
  });
