import 'dotenv/config';
import path from 'node:path';

export interface PipelineConfig {
  rootDir: string;
  projectsDir: string;
  assetsDir: string;
  geminiApiKey: string;
  imageProvider: 'gemini' | 'fal';
  falKey: string;
  ttsProvider: 'edge' | 'elevenlabs';
  edgeTtsVoice: string;
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;
  elevenLabsModelId: string;
  video: {
    width: number;
    height: number;
    fps: number;
  };
}

export function getConfig(): PipelineConfig {
  const rootDir = process.cwd();
  return {
    rootDir,
    projectsDir: path.join(rootDir, 'projects'),
    assetsDir: path.join(rootDir, 'assets'),
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    imageProvider: (process.env.IMAGE_PROVIDER as 'gemini' | 'fal') || 'gemini',
    falKey: process.env.FAL_KEY ?? '',
    ttsProvider: (process.env.TTS_PROVIDER as 'edge' | 'elevenlabs') || 'edge',
    edgeTtsVoice: process.env.EDGE_TTS_VOICE || 'vi-VN-HoaiMyNeural',
    elevenLabsApiKey: process.env.ELEVENLABS_API_KEY ?? '',
    elevenLabsVoiceId:
      process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB',
    elevenLabsModelId:
      process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2',
    video: {
      width: 1080,
      height: 1920,
      fps: 30,
    },
  };
}
