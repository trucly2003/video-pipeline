import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getConfig } from '../config.js';
import { WordTimestamp } from '../types/project.js';
import { ensureDir } from '../utils/fs-helpers.js';

export interface TtsResult {
  audioPath: string;
  words: WordTimestamp[];
}

interface ElevenLabsAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

function alignmentToWords(alignment: ElevenLabsAlignment): WordTimestamp[] {
  const words: WordTimestamp[] = [];
  let currentWord = '';
  let wordStartMs = -1;
  let wordEndMs = 0;

  for (let i = 0; i < alignment.characters.length; i++) {
    const ch = alignment.characters[i];
    const startMs = Math.round(alignment.character_start_times_seconds[i] * 1000);
    const endMs = Math.round(alignment.character_end_times_seconds[i] * 1000);

    if (/\s/.test(ch)) {
      if (currentWord.length > 0) {
        words.push({ word: currentWord, startMs: wordStartMs, endMs: wordEndMs });
        currentWord = '';
        wordStartMs = -1;
      }
    } else {
      if (wordStartMs === -1) {
        wordStartMs = startMs;
      }
      currentWord += ch;
      wordEndMs = endMs;
    }
  }

  if (currentWord.length > 0) {
    words.push({ word: currentWord, startMs: wordStartMs, endMs: wordEndMs });
  }

  return words;
}

async function synthesizeWithElevenLabs(
  text: string,
  outputPath: string
): Promise<TtsResult> {
  const config = getConfig();
  if (!config.elevenLabsApiKey) {
    throw new Error('Missing ELEVENLABS_API_KEY in .env');
  }

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${config.elevenLabsVoiceId}/with-timestamps`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': config.elevenLabsApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      model_id: config.elevenLabsModelId,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs error (${res.status}): ${await res.text()}`);
  }

  const data = (await res.json()) as {
    audio_base64: string;
    alignment: ElevenLabsAlignment;
  };

  await ensureDir(path.dirname(outputPath));
  await fs.writeFile(outputPath, Buffer.from(data.audio_base64, 'base64'));

  return {
    audioPath: outputPath,
    words: alignmentToWords(data.alignment),
  };
}

async function synthesizeWithEdgeTts(
  text: string,
  outputPath: string
): Promise<TtsResult> {
  const config = getConfig();
  const tts = new MsEdgeTTS();
  await tts.setMetadata(
    config.edgeTtsVoice,
    OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    { wordBoundaryEnabled: true }
  );

  await ensureDir(path.dirname(outputPath));
  const { audioStream, metadataStream } = tts.toStream(text);

  const audioChunks: Buffer[] = [];
  const words: WordTimestamp[] = [];

  await Promise.race([
    Promise.all([
      new Promise<void>((resolve, reject) => {
        audioStream.on('data', (chunk: Buffer) => audioChunks.push(chunk));
        audioStream.on('end', () => resolve());
        audioStream.on('error', reject);
      }),
      metadataStream
        ? new Promise<void>((resolve, reject) => {
            metadataStream.on('data', (raw: Buffer) => {
              try {
                const parsed = JSON.parse(raw.toString()) as {
                  Metadata?: Array<{
                    Type?: string;
                    Data?: {
                      Offset?: number;
                      Duration?: number;
                      text?: { Text?: string };
                    };
                  }>;
                };
                for (const item of parsed.Metadata ?? []) {
                  if (item.Type === 'WordBoundary' && item.Data?.text?.Text) {
                    const startMs = Math.round((item.Data.Offset ?? 0) / 10000);
                    const durationMs = Math.round(
                      (item.Data.Duration ?? 0) / 10000
                    );
                    words.push({
                      word: item.Data.text.Text,
                      startMs,
                      endMs: startMs + durationMs,
                    });
                  }
                }
              } catch {
                // Ignore non-JSON metadata chunks
              }
            });
            metadataStream.on('end', () => resolve());
            metadataStream.on('error', reject);
          })
        : Promise.resolve(),
    ]),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Edge-TTS stream timeout')), 6000)
    ),
  ]);

  await fs.writeFile(outputPath, Buffer.concat(audioChunks));

  return {
    audioPath: outputPath,
    words,
  };
}

function buildEstimatedWords(text: string, totalMs: number): WordTimestamp[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalChars = tokens.reduce((sum, w) => sum + w.length, 0) || 1;
  let cursorMs = 0;
  return tokens.map((word) => {
    const sliceMs = Math.max(120, Math.round((word.length / totalChars) * totalMs));
    const item = { word, startMs: cursorMs, endMs: cursorMs + sliceMs };
    cursorMs += sliceMs;
    return item;
  });
}

async function synthesizeWithGoogleTts(
  text: string,
  outputPath: string
): Promise<TtsResult> {
  const chunks = text.match(/.{1,180}(?:\s|$)/g) ?? [text];
  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const q = chunk.trim();
    if (!q) continue;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(q)}&tl=vi&client=tw-ob`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!res.ok) {
      throw new Error(`Google TTS fallback failed (${res.status})`);
    }
    buffers.push(Buffer.from(await res.arrayBuffer()));
  }

  await ensureDir(path.dirname(outputPath));
  const combined = Buffer.concat(buffers);
  await fs.writeFile(outputPath, combined);

  // Estimate duration (~12000 bytes/sec for 96kbps MP3 or ~160ms/char)
  const estimatedMs = Math.max(1500, text.length * 85);
  return {
    audioPath: outputPath,
    words: buildEstimatedWords(text, estimatedMs),
  };
}

let edgeTtsUnavailable = false;

export async function synthesizeSpeech(
  text: string,
  outputPath: string
): Promise<TtsResult> {
  const config = getConfig();
  if (config.ttsProvider === 'elevenlabs') {
    return synthesizeWithElevenLabs(text, outputPath);
  }
  if (!edgeTtsUnavailable) {
    try {
      return await Promise.race([
        synthesizeWithEdgeTts(text, outputPath),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Edge-TTS timeout')), 5000)
        ),
      ]);
    } catch {
      edgeTtsUnavailable = true;
    }
  }
  return synthesizeWithGoogleTts(text, outputPath);
}
