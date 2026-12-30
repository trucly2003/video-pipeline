import { z } from 'zod';

export const MoodSchema = z.enum([
  'warm',
  'happy',
  'funny',
  'tense',
  'sad',
  'inspiring',
  'calm',
]);
export type Mood = z.infer<typeof MoodSchema>;

export const EmotionSchema = z.enum([
  'neutral',
  'happy',
  'excited',
  'sad',
  'surprised',
  'thinking',
]);
export type CharacterEmotion = z.infer<typeof EmotionSchema>;

export const CameraMotionSchema = z.enum([
  'zoom-in',
  'zoom-out',
  'pan-left',
  'pan-right',
  'static',
]);
export type CameraMotion = z.infer<typeof CameraMotionSchema>;

export const SfxTypeSchema = z.enum([
  'pop',
  'whoosh',
  'ding',
  'laugh',
  'chime',
  'none',
]);
export type SfxType = z.infer<typeof SfxTypeSchema>;

export const CharacterAppearanceSchema = z
  .object({
    skinColor: z.string().default('#D9A077'),
    hairColor: z.string().default('#2B2623'),
    hairStyle: z.enum(['short', 'long']).default('short'),
    shirtColor: z.string().default('#5B8DB8'),
    pantsColor: z.string().default('#323B4C'),
    hat: z.enum(['none', 'hardhat', 'cap', 'beanie']).default('none'),
    hatColor: z.string().default('#E6C235'),
    stubble: z.boolean().default(false),
  })
  .optional();
export type CharacterAppearance = z.infer<typeof CharacterAppearanceSchema>;

export const SceneSettingSchema = z
  .enum(['city-dusk', 'city-day', 'night', 'indoor-warm', 'park'])
  .default('city-dusk');
export type SceneSetting = z.infer<typeof SceneSettingSchema>;

export const SceneScriptSchema = z.object({
  id: z.string(),
  title: z.string(),
  narration: z.string(),
  visualPrompt: z.string(),
  characterName: z.string(),
  emotion: EmotionSchema,
  cameraMotion: CameraMotionSchema,
  setting: SceneSettingSchema.optional(),
  sfx: z.object({
    type: SfxTypeSchema,
    atMs: z.number().optional(),
  }),
  estimatedDurationSec: z.number().positive(),
});
export type SceneScript = z.infer<typeof SceneScriptSchema>;

export const CharacterDesignSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  visualPrompt: z.string(),
  appearance: CharacterAppearanceSchema,
});
export type CharacterDesign = z.infer<typeof CharacterDesignSchema>;

export const ProjectScriptSchema = z.object({
  projectId: z.string(),
  title: z.string(),
  ideaSummary: z.string(),
  mood: MoodSchema,
  artStylePrompt: z.string(),
  characters: z.array(CharacterDesignSchema),
  scenes: z.array(SceneScriptSchema).min(1),
  approved: z.boolean().default(false),
});
export type ProjectScript = z.infer<typeof ProjectScriptSchema>;

export const VisualManifestSchema = z.object({
  characters: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      imagePath: z.string(),
    })
  ),
  scenes: z.array(
    z.object({
      sceneId: z.string(),
      imagePath: z.string(),
    })
  ),
  approved: z.boolean().default(false),
});
export type VisualManifest = z.infer<typeof VisualManifestSchema>;

export const WordTimestampSchema = z.object({
  word: z.string(),
  startMs: z.number(),
  endMs: z.number(),
});
export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export const TimelineSceneSchema = z.object({
  id: z.string(),
  title: z.string(),
  narration: z.string(),
  imagePath: z.string().optional(),
  audioPath: z.string(),
  sfxPath: z.string().optional(),
  startMs: z.number(),
  durationMs: z.number(),
  emotion: EmotionSchema,
  cameraMotion: CameraMotionSchema,
  setting: SceneSettingSchema.optional(),
  appearance: CharacterAppearanceSchema,
  words: z.array(WordTimestampSchema),
});
export type TimelineScene = z.infer<typeof TimelineSceneSchema>;

export const TimelineDataSchema = z.object({
  projectId: z.string(),
  title: z.string(),
  fps: z.number().default(30),
  width: z.number().default(1080),
  height: z.number().default(1920),
  bgmPath: z.string().optional(),
  mixedAudioPath: z.string().optional(),
  totalDurationMs: z.number(),
  scenes: z.array(TimelineSceneSchema),
});
export type TimelineData = z.infer<typeof TimelineDataSchema>;
