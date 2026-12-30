import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getConfig } from '../config.js';
import { ProjectScript, ProjectScriptSchema } from '../types/project.js';
import { ensureDir, getProjectDir, writeJson } from '../utils/fs-helpers.js';

export async function generateScript(
  projectId: string,
  topic: string,
  targetDurationSec = 150
): Promise<{ script: ProjectScript; scriptJsonPath: string; scriptMdPath: string }> {
  const config = getConfig();
  if (!config.geminiApiKey) {
    throw new Error('Missing GEMINI_API_KEY in .env');
  }

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const sceneCount = Math.max(8, Math.round(targetDurationSec / 10));

  const prompt = `Bạn là biên kịch & người kể chuyện chuyên viết kịch bản TikTok 9:16 theo phong cách **kể chuyện có thật / truyền thuyết đô thị / bí ẩn địa danh** cực kỳ cuốn hút.
Hãy viết kịch bản cho chủ đề: "${topic}".
Thời lượng mục tiêu: khoảng ${targetDurationSec} giây (~${sceneCount} cảnh, mỗi cảnh 7-12 giây).

YÊU CẦU BẮT BUỘC:
1. **Hook 3 giây đầu (cảnh 1):** Mở thẳng bằng câu hỏi rùng mình, mốc thời gian hoặc chi tiết địa danh có thật để giữ chân người xem ngay lập tức.
2. **Chi tiết chân thực:** Lồng ghép địa danh, năm tháng, lời kể nhân chứng (bảo vệ, tài xế, người dân) tạo cảm giác như câu chuyện có thật; câu văn ngắn gọn tự nhiên.
2. Mô tả hình ảnh (visualPrompt, artStylePrompt) bằng Tiếng Anh để đưa vào AI tạo ảnh (phong cách: warm relatable 2D cartoon illustration, expressive human characters, cozy lighting, vertical 9:16 composition, clean lines).
3. Trả về JSON hợp lệ theo đúng cấu trúc sau (không bọc markdown):
{
  "projectId": "${projectId}",
  "title": "Tiêu đề hấp dẫn",
  "ideaSummary": "Tóm tắt ý tưởng & thông điệp chính 2-3 câu",
  "mood": "warm" | "happy" | "funny" | "tense" | "sad" | "inspiring" | "calm",
  "artStylePrompt": "Mô tả phong cách vẽ chung bằng tiếng Anh",
  "characters": [
    {
      "id": "char-1",
      "name": "Tên nhân vật",
      "description": "Mô tả tính cách, ngoại hình bằng tiếng Việt",
      "visualPrompt": "Mô tả ngoại hình nhân vật bằng tiếng Anh để vẽ chân dung"
    }
  ],
  "scenes": [
    {
      "id": "scene-01",
      "title": "Tên cảnh ngắn",
      "narration": "Lời thoại tiếng Việt cho cảnh này",
      "visualPrompt": "Mô tả khung hình cảnh này bằng tiếng Anh",
      "characterName": "Tên nhân vật chính trong cảnh",
      "emotion": "neutral" | "happy" | "excited" | "sad" | "surprised" | "thinking",
      "cameraMotion": "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "static",
      "sfx": { "type": "pop" | "whoosh" | "ding" | "laugh" | "chime" | "none", "atMs": 200 },
      "estimatedDurationSec": 10
    }
  ],
  "approved": false
}`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned empty script response.');
  }

  const parsed = ProjectScriptSchema.parse({
    ...JSON.parse(text),
    projectId,
    approved: false,
  });

  const projectDir = getProjectDir(config.projectsDir, projectId);
  await ensureDir(projectDir);

  const scriptJsonPath = path.join(projectDir, 'script.json');
  const scriptMdPath = path.join(projectDir, 'script.md');

  await writeJson(scriptJsonPath, parsed);
  await fs.writeFile(scriptMdPath, formatScriptMarkdown(parsed), 'utf-8');

  return { script: parsed, scriptJsonPath, scriptMdPath };
}

function formatScriptMarkdown(script: ProjectScript): string {
  const lines: string[] = [
    `# ${script.title}`,
    '',
    `**Project ID:** \`${script.projectId}\` | **Mood:** \`${script.mood}\` | **Trạng thái duyệt:** ${script.approved ? '✅ Đã duyệt' : '⏳ Chờ duyệt (Gate 1)'}`,
    '',
    `## Ý tưởng & Thông điệp`,
    script.ideaSummary,
    '',
    `## Nhân vật`,
    ...script.characters.map(
      (c) => `- **${c.name}** (\`${c.id}\`): ${c.description}`
    ),
    '',
    `## Phân cảnh (${script.scenes.length} cảnh)`,
    ...script.scenes.flatMap((s, idx) => [
      `### ${idx + 1}. ${s.title} (\`${s.id}\` - ~${s.estimatedDurationSec}s)`,
      `- **Nhân vật:** ${s.characterName} (${s.emotion}) | **Camera:** ${s.cameraMotion} | **SFX:** ${s.sfx.type}`,
      `- **Lời thoại:** "${s.narration}"`,
      `- **Visual Prompt:** _${s.visualPrompt}_`,
      '',
    ]),
  ];
  return lines.join('\n');
}
