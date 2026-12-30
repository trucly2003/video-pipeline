import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { Markup, Telegraf } from 'telegraf';
import { ensureDir, readJson, writeJson } from '../utils/fs-helpers.js';
import {
  BotStoryPlan,
  BotStoryPlanSchema,
  buildFilmFiles,
  writeStoryJs,
} from './scene-builder.js';

const execFileAsync = promisify(execFile);

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? '';
const ALLOWED_IDS = (process.env.ALLOWED_TELEGRAM_IDS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!BOT_TOKEN) {
  console.error('❌ Missing TELEGRAM_BOT_TOKEN in .env');
  process.exit(1);
}
if (!GEMINI_API_KEY) {
  console.error('❌ Missing GEMINI_API_KEY in .env');
  process.exit(1);
}

const ROOT = process.cwd();
const LEMO_DIR = path.join(ROOT, 'lemo-opuscar');
const FILMS_DIR = path.join(LEMO_DIR, 'films');
const PYTHON_BIN =
  process.platform === 'win32'
    ? path.join(ROOT, '.venv', 'Scripts', 'python.exe')
    : path.join(ROOT, '.venv', 'bin', 'python');

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
const bot = new Telegraf(BOT_TOKEN);
const editModeByChat = new Map<number, { projectId: string; gate: 1 | 2 }>();
const STATE_PATH = path.join(ROOT, 'bot_state.json');

interface PersistedState {
  voices: Record<string, string>;
  refStyles: Record<
    string,
    {
      styleSummary: string;
      mood: 'horror' | 'warm' | 'happy' | 'inspiring';
      palette: { skyTop: string; skyBot: string; ground: string; shirtColor: string; accentColor: string };
    }
  >;
}

let persisted: PersistedState = { voices: {}, refStyles: {} };
try {
  persisted = JSON.parse(await fs.readFile(STATE_PATH, 'utf-8')) as PersistedState;
} catch {
  // Fresh state
}

async function saveState(): Promise<void> {
  await writeJson(STATE_PATH, persisted);
}

let renderQueue: Promise<void> = Promise.resolve();
function enqueueRender(task: () => Promise<void>): Promise<void> {
  const next = renderQueue.then(task, task);
  renderQueue = next.catch(() => {});
  return next;
}

function isAllowed(userId?: number): boolean {
  if (ALLOWED_IDS.length === 0) return true;
  return userId !== undefined && ALLOWED_IDS.includes(String(userId));
}

async function findChromeShell(): Promise<string> {
  if (process.env.PLAYWRIGHT_CHROME) return process.env.PLAYWRIGHT_CHROME;
  const remotionDir = path.join(ROOT, 'node_modules', '.remotion', 'chrome-headless-shell');
  try {
    const entries = await fs.readdir(remotionDir, { recursive: true });
    const exe = entries.find((e) => e.endsWith('chrome-headless-shell.exe') || e.endsWith('chrome-headless-shell'));
    if (exe) return path.join(remotionDir, exe);
  } catch {
    // Fallback to default playwright
  }
  return '';
}

async function getFfmpegBin(): Promise<string> {
  const mod = (await import('ffmpeg-static')).default as string | null;
  return mod || 'ffmpeg';
}

async function researchTopicFacts(topic: string): Promise<string> {
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Hãy tìm và tóm tắt ngắn gọn (4-6 gạch đầu dòng) các thông tin có thật, địa danh, mốc thời gian, hoặc giai thoại/truyền thuyết đô thị nổi tiếng ở Việt Nam liên quan đến: "${topic}". Chỉ nêu các chi tiết hấp dẫn nhất để đưa vào video kể chuyện.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    return res.text?.trim() ?? '';
  } catch {
    return '';
  }
}

async function generateStoryPlan(
  topic: string,
  narratorVoice: string,
  refStyle?: {
    styleSummary: string;
    mood: 'horror' | 'warm' | 'happy' | 'inspiring';
    palette: { skyTop: string; skyBot: string; ground: string; shirtColor: string; accentColor: string };
  }
): Promise<BotStoryPlan> {
  const slug =
    topic
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'story';
  const projectId = `${slug}-${Date.now().toString().slice(-4)}`;

  const realFacts = await researchTopicFacts(topic);
  const factsBlock = realFacts
    ? `\nTƯ LIỆU THỰC TẾ & GIAI THOẠI THU THẬP ĐƯỢC (hãy lồng ghép tự nhiên vào lời kể):\n${realFacts}\n`
    : '';

  const styleHint = refStyle
    ? `\nÁp dụng phong cách & bảng màu từ ảnh mẫu của người dùng: ${refStyle.styleSummary}, mood="${refStyle.mood}", palette=${JSON.stringify(refStyle.palette)}.`
    : '';

  const prompt = `Bạn là biên kịch & người kể chuyện chuyên viết kịch bản TikTok 9:16 (> 2 phút) theo phong cách **kể chuyện có thật / truyền thuyết đô thị / bí ẩn địa danh** cực kỳ cuốn hút.
Chủ đề: "${topic}".${factsBlock}${styleHint}

NGUYÊN TẮC KỂ CHUYỆN THU HÚT:
1. **Hook 3 giây đầu (câu n1):** Phải đánh thẳng vào sự tò mò bằng địa danh có thật, mốc thời gian, hoặc câu hỏi gây rùng mình/tò mò khiến người xem không lướt qua được.
2. **Chi tiết chân thực:** Lồng ghép tên đường, địa danh, năm tháng, giai thoại truyền miệng hoặc lời kể của nhân chứng (bác bảo vệ, tài xế xe tải, người dân địa phương...) để tạo cảm giác chân thật như phóng sự/trải nghiệm thật.
3. **Nhịp điệu cao trào:** Chia 6-8 cảnh qua nhiều buổi (morning, dusk, night-room, night-street, horror-closeup, dawn), giữ câu văn ngắn gọn (<= 25 từ/câu), tổng 15-18 câu, kết thúc bằng một câu đọng lại hoặc cú twist lạnh gáy.
4. **Đa giọng nhân vật:** Lời dẫn chuyện ("isDialogue": false) dùng "${narratorVoice}"; mỗi nhân chứng/nhân vật nói trực tiếp ("isDialogue": true) gán 1 giọng riêng từ ["Thái Sơn", "Hải Đăng", "Ngọc Linh", "Mỹ Duyên", "Trúc Ly", "Thiện Minh"].
5. Chọn "mood" phù hợp ("horror" | "warm" | "happy" | "inspiring").

Trả về JSON thuần theo đúng cấu trúc:
{
  "projectId": "${projectId}",
  "title": "Tiêu đề ngắn gọn, giật gân/tò mò",
  "summary": "Tóm tắt cốt truyện 2-3 câu",
  "mood": "horror",
  "palette": { "skyTop": "#1E2638", "skyBot": "#4B5B78", "ground": "#2D323E", "shirtColor": "#4D7EA8", "accentColor": "#D6BE82" },
  "shots": [
    {
      "id": "shot-1",
      "badge": "08:00 SÁNG",
      "setting": "morning" | "dusk" | "night-room" | "night-street" | "horror-closeup" | "dawn",
      "walking": true | false,
      "emotion": "neutral" | "worried" | "scared" | "stern" | "shocked",
      "lines": [
        { "id": "n1", "text": "Câu hook mở đầu...", "isDialogue": false, "speaker": "", "voice": "${narratorVoice}" }
      ]
    }
  ]
}`;

  const res = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });

  const text = res.text?.trim();
  if (!text) throw new Error('Gemini returned empty response.');
  return BotStoryPlanSchema.parse({
    ...JSON.parse(text),
    projectId,
  });
}

async function reviseStoryPlan(
  currentPlan: BotStoryPlan,
  instruction: string
): Promise<BotStoryPlan> {
  const prompt = `Bạn là biên kịch phim hoạt hình 2D 9:16. Dưới đây là kịch bản JSON hiện tại:
${JSON.stringify(currentPlan, null, 2)}

Người dùng yêu cầu chỉnh sửa: "${instruction}"

Hãy chỉnh sửa kịch bản theo đúng yêu cầu và trả về JSON thuần cùng cấu trúc (giữ nguyên projectId: "${currentPlan.projectId}").`;

  const res = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });

  const text = res.text?.trim();
  if (!text) throw new Error('Gemini returned empty response.');
  return BotStoryPlanSchema.parse({
    ...JSON.parse(text),
    projectId: currentPlan.projectId,
  });
}

function formatGate1Text(plan: BotStoryPlan): string {
  const flatLines = plan.shots.flatMap((s) =>
    s.lines.map((l) => ({ id: l.id, text: l.text }))
  );
  return (
    `🛑 *CỔNG DUYỆT 1 (Gate 1) — Kịch bản*\n` +
    `📌 *Tiêu đề:* ${plan.title}\n` +
    `📝 *Tóm tắt:* ${plan.summary}\n` +
    `🎞️ *Số cảnh:* ${plan.shots.length} cảnh (${flatLines.length} câu thoại)\n\n` +
    flatLines
      .slice(0, 6)
      .map((l, i) => `${i + 1}. _${l.text}_`)
      .join('\n') +
    (flatLines.length > 6 ? `\n... _(và ${flatLines.length - 6} câu nữa)_` : '')
  );
}

bot.use((ctx, next) => {
  if (!isAllowed(ctx.from?.id)) {
    return ctx.reply('⛔ Bạn không có quyền sử dụng bot này.');
  }
  return next();
});

bot.start((ctx) =>
  ctx.reply(
    '🎬 *Chào mừng đến với Video Pipeline Agent!*\n\n' +
      'Bạn có thể:\n' +
      '• Nhắn bất kỳ **chủ đề câu chuyện** nào (kinh dị, đời thường, hài hước, truyền cảm hứng...)\n' +
      '• Gửi **1 ảnh mẫu** (kèm chủ đề hoặc gửi trước) để Bot lấy tông màu & mood theo ảnh!\n' +
      '• Gõ `/styles` để xem mẫu phong cách, `/voices` để chọn giọng đọc VieNeu-TTS.\n\n' +
      'Quy trình: **Gate 1 (Duyệt/Sửa kịch bản)** → **Gate 2 (Duyệt/Sửa ảnh)** → **Xuất `.mp4` giọng Thiện Minh + Nhạc nền**.',
    { parse_mode: 'Markdown' }
  )
);

bot.command('styles', async (ctx) => {
  const candidates = [
    { slug: 'scifi-toon', label: 'Hoạt hình 2D nét viền đen (giống mẫu)' },
    { slug: 'midcentury-toon', label: 'Hoạt hình 2D cổ điển ấm áp' },
    { slug: 'hd-2d', label: '2.5D Pixel Art Diorama' },
    { slug: 'watercolor', label: 'Tranh màu nước nghệ thuật' },
  ];
  const media = [];
  for (const c of candidates) {
    const p = path.join(LEMO_DIR, 'styles', c.slug, 'poster.jpg');
    try {
      await fs.access(p);
      media.push({ type: 'photo' as const, media: { source: p }, caption: `${c.slug}: ${c.label}` });
    } catch {
      // skip missing poster
    }
  }
  if (media.length > 0) {
    await ctx.replyWithMediaGroup(media);
  }
  await ctx.reply('🎨 Bạn có thể gửi trực tiếp 1 ảnh mẫu hoặc nhắn chủ đề để mình tự phối màu & nhạc nền phù hợp nhé!');
});

bot.command('voices', async (ctx) => {
  const current = persisted.voices[String(ctx.chat.id)] || 'Thiện Minh';
  const voices = [
    ['Thiện Minh', '⭐ Thiện Minh (Nam · Bắc · Kể chuyện)'],
    ['Thái Sơn', 'Thái Sơn (Nam · Nam · Kể chuyện)'],
    ['Hải Đăng', 'Hải Đăng (Nam · Bắc · Tự nhiên)'],
    ['Ngọc Linh', 'Ngọc Linh (Nữ · Bắc · Kể chuyện)'],
    ['Mỹ Duyên', 'Mỹ Duyên (Nữ · Nam · Đọc truyện)'],
    ['Trúc Ly', 'Trúc Ly (Nữ · Bắc · Tự nhiên)'],
  ];
  await ctx.reply(
    `🎙️ *Giọng đọc hiện tại:* \`${current}\`\nChọn giọng đọc VieNeu-TTS bạn muốn dùng:`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(
        voices.map(([id, label]) => [
          Markup.button.callback(id === current ? `✅ ${label}` : label, `set_voice:${id}`),
        ])
      ),
    }
  );
});

bot.action(/^set_voice:(.+)$/, async (ctx) => {
  const voice = ctx.match[1];
  if (ctx.chat?.id) {
    persisted.voices[String(ctx.chat.id)] = voice;
    await saveState();
  }
  await ctx.answerCbQuery(`Đã chọn giọng ${voice}`);
  await ctx.reply(`✅ Đã đổi giọng đọc mặc định sang **${voice}** (VieNeu-TTS).`, {
    parse_mode: 'Markdown',
  });
});

bot.on('photo', async (ctx) => {
  const photos = ctx.message.photo;
  const largest = photos[photos.length - 1];
  const waitMsg = await ctx.reply('🎨 Đang phân tích bảng màu & phong cách từ ảnh mẫu của bạn...');
  try {
    const link = await ctx.telegram.getFileLink(largest.file_id);
    const imgRes = await fetch(link.href);
    const base64 = Buffer.from(await imgRes.arrayBuffer()).toString('base64');

    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: { mimeType: 'image/jpeg', data: base64 },
        },
        {
          text: 'Phân tích ảnh minh họa này và trả về JSON thuần: { "styleSummary": "mô tả ngắn phong cách bằng tiếng Việt", "mood": "horror" | "warm" | "happy" | "inspiring", "palette": { "skyTop": "#hex", "skyBot": "#hex", "ground": "#hex", "shirtColor": "#hex", "accentColor": "#hex" } }',
        },
      ],
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(res.text?.trim() || '{}');
    persisted.refStyles[String(ctx.chat.id)] = parsed;
    await saveState();
    await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

    const caption = ctx.message.caption?.trim();
    if (caption) {
      const narrator = persisted.voices[String(ctx.chat.id)] || 'Thiện Minh';
      await ctx.reply(`✅ Đã lưu style ảnh mẫu (*${parsed.styleSummary}*, mood: \`${parsed.mood}\`). Đang viết kịch bản cho chủ đề của bạn...`, { parse_mode: 'Markdown' });
      const plan = await generateStoryPlan(caption, narrator, parsed);
      const filmDir = path.join(FILMS_DIR, plan.projectId);
      await ensureDir(filmDir);
      const flatLines = plan.shots.flatMap((s) =>
        s.lines.map((l) => ({ id: l.id, text: l.text, ...(l.voice ? { voice: l.voice } : {}) }))
      );
      await writeJson(path.join(filmDir, 'lines.json'), flatLines);
      await writeJson(path.join(filmDir, 'meta.json'), {
        projectId: plan.projectId,
        style: 'scifi-toon',
        fps: 24,
        size: '1080x1920',
        gate1Approved: false,
        gate2Approved: false,
      });
      await writeJson(path.join(filmDir, 'story_plan.json'), plan);
      await ctx.reply(formatGate1Text(plan), {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('✅ Duyệt Kịch bản (Gate 1)', `approve_g1:${plan.projectId}`)],
          [
            Markup.button.callback('✏️ Sửa kịch bản', `edit_g1:${plan.projectId}`),
            Markup.button.callback('❌ Hủy', `cancel:${plan.projectId}`),
          ],
        ]),
      });
    } else {
      await ctx.reply(`✅ Đã học bảng màu & phong cách từ ảnh (*${parsed.styleSummary}*, mood: \`${parsed.mood}\`).\nBây giờ bạn nhắn **chủ đề câu chuyện** để mình áp dụng luôn nhé!`, { parse_mode: 'Markdown' });
    }
  } catch (err) {
    await ctx.reply(`❌ Lỗi đọc ảnh mẫu: ${String(err)}`);
  }
});

bot.on('text', async (ctx) => {
  const topic = ctx.message.text.trim();
  if (topic.startsWith('/')) return;

  const pendingEdit = editModeByChat.get(ctx.chat.id);
  if (pendingEdit) {
    editModeByChat.delete(ctx.chat.id);
    const filmDir = path.join(FILMS_DIR, pendingEdit.projectId);
    const waitMsg = await ctx.reply('✏️ Đang chỉnh sửa theo yêu cầu của bạn...');
    try {
      const currentPlan = BotStoryPlanSchema.parse(
        await readJson(path.join(filmDir, 'story_plan.json'))
      );
      const updatedPlan = await reviseStoryPlan(currentPlan, topic);
      const flatLines = updatedPlan.shots.flatMap((s) =>
        s.lines.map((l) => ({ id: l.id, text: l.text, ...(l.voice ? { voice: l.voice } : {}) }))
      );
      await writeJson(path.join(filmDir, 'lines.json'), flatLines);
      await writeJson(path.join(filmDir, 'story_plan.json'), updatedPlan);
      await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

      if (pendingEdit.gate === 1) {
        return ctx.reply(formatGate1Text(updatedPlan), {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ Duyệt Kịch bản (Gate 1)', `approve_g1:${updatedPlan.projectId}`)],
            [
              Markup.button.callback('✏️ Sửa tiếp', `edit_g1:${updatedPlan.projectId}`),
              Markup.button.callback('❌ Hủy', `cancel:${updatedPlan.projectId}`),
            ],
          ]),
        });
      }

      // Gate 2 edit: rebuild 2D files and re-render 3 preview stills
      await buildFilmFiles(filmDir, updatedPlan);
      const chrome = await findChromeShell();
      const outDir = path.join(filmDir, 'out');
      const t1 = 3;
      const t2 = Math.max(10, Math.floor(updatedPlan.shots.length / 2) * 7);
      const t3 = Math.max(20, (updatedPlan.shots.length - 1) * 7);
      await execFileAsync(
        'node',
        ['core/render/still.mjs', `films/${updatedPlan.projectId}`, String(t1), String(t2), String(t3), '--size', '1080x1920', '--out', `films/${updatedPlan.projectId}/out`],
        { cwd: LEMO_DIR, env: { ...process.env, ...(chrome ? { PLAYWRIGHT_CHROME: chrome } : {}) } }
      );
      const stills = [`t_${t1}.jpg`, `t_${t2}.jpg`, `t_${t3}.jpg`].map((f) => ({
        type: 'photo' as const,
        media: { source: path.join(outDir, f) },
      }));
      await ctx.replyWithMediaGroup(stills);
      return ctx.reply(
        `🛑 *CỔNG DUYỆT 2 (Gate 2 — Đã chỉnh)*\nBạn kiểm tra lại 3 khung hình mới nhé!`,
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ Duyệt Hình ảnh & Tạo Video (Gate 2)', `approve_g2:${updatedPlan.projectId}`)],
            [
              Markup.button.callback('✏️ Sửa cảnh tiếp', `edit_g2:${updatedPlan.projectId}`),
              Markup.button.callback('❌ Hủy', `cancel:${updatedPlan.projectId}`),
            ],
          ]),
        }
      );
    } catch (err) {
      return ctx.reply(`❌ Lỗi chỉnh sửa: ${String(err)}`);
    }
  }

  if (/^(chào|hi|hello|hey|alo|xin chào)[!.\s]*$/i.test(topic)) {
    return ctx.reply(
      '👋 Chào bạn! Bạn hãy nhắn cho mình **chủ đề câu chuyện** muốn làm video nhé (ví dụ: *"Kể chuyện kinh dị về chuyến xe buýt cuối ngày"*).',
      { parse_mode: 'Markdown' }
    );
  }

  const waitMsg = await ctx.reply('✍️ Đang lên ý tưởng & viết kịch bản (Gate 1)...');
  try {
    const narrator = persisted.voices[String(ctx.chat.id)] || 'Thiện Minh';
    const plan = await generateStoryPlan(
      topic,
      narrator,
      persisted.refStyles[String(ctx.chat.id)]
    );
    const filmDir = path.join(FILMS_DIR, plan.projectId);
    await ensureDir(filmDir);

    const flatLines = plan.shots.flatMap((s) =>
      s.lines.map((l) => ({ id: l.id, text: l.text, ...(l.voice ? { voice: l.voice } : {}) }))
    );
    await writeJson(path.join(filmDir, 'lines.json'), flatLines);
    await writeJson(path.join(filmDir, 'meta.json'), {
      projectId: plan.projectId,
      style: 'scifi-toon',
      fps: 24,
      size: '1080x1920',
      gate1Approved: false,
      gate2Approved: false,
    });
    await writeJson(path.join(filmDir, 'story_plan.json'), plan);

    await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
    await ctx.reply(formatGate1Text(plan), {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('✅ Duyệt Kịch bản (Gate 1)', `approve_g1:${plan.projectId}`)],
        [
          Markup.button.callback('✏️ Sửa kịch bản', `edit_g1:${plan.projectId}`),
          Markup.button.callback('❌ Hủy', `cancel:${plan.projectId}`),
        ],
      ]),
    });
  } catch (err) {
    await ctx.reply(`❌ Lỗi tạo kịch bản: ${String(err)}`);
  }
});

bot.action(/^approve_g1:(.+)$/, async (ctx) => {
  const projectId = ctx.match[1];
  await ctx.answerCbQuery('Đã duyệt Gate 1! Đang dựng ảnh xem trước...');
  const filmDir = path.join(FILMS_DIR, projectId);

  try {
    const metaPath = path.join(filmDir, 'meta.json');
    const meta = await readJson<Record<string, unknown>>(metaPath);
    meta.gate1Approved = true;
    await writeJson(metaPath, meta);

    const plan = BotStoryPlanSchema.parse(
      await readJson(path.join(filmDir, 'story_plan.json'))
    );
    await buildFilmFiles(filmDir, plan);

    const chrome = await findChromeShell();
    const outDir = path.join(filmDir, 'out');
    await ensureDir(outDir);

    // Pick 3 representative timestamps across shots
    const t1 = 3;
    const t2 = Math.max(10, Math.floor(plan.shots.length / 2) * 7);
    const t3 = Math.max(20, (plan.shots.length - 1) * 7);

    await execFileAsync(
      'node',
      [
        'core/render/still.mjs',
        `films/${projectId}`,
        String(t1),
        String(t2),
        String(t3),
        '--size',
        '1080x1920',
        '--out',
        `films/${projectId}/out`,
      ],
      {
        cwd: LEMO_DIR,
        env: { ...process.env, ...(chrome ? { PLAYWRIGHT_CHROME: chrome } : {}) },
      }
    );

    const stills = [`t_${t1}.jpg`, `t_${t2}.jpg`, `t_${t3}.jpg`].map((f) => ({
      type: 'photo' as const,
      media: { source: path.join(outDir, f) },
    }));

    await ctx.replyWithMediaGroup(stills);
    await ctx.reply(
      `🛑 *CỔNG DUYỆT 2 (Gate 2) — Hình ảnh xem trước*\n` +
        `Bạn kiểm tra 3 khung hình 2D phía trên. Bấm duyệt để bắt đầu tạo giọng **Thiện Minh (VieNeu-TTS)** và xuất video \`.mp4\` nhé!`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('✅ Duyệt Hình ảnh & Tạo Video (Gate 2)', `approve_g2:${projectId}`)],
          [
            Markup.button.callback('✏️ Sửa cảnh', `edit_g2:${projectId}`),
            Markup.button.callback('❌ Hủy', `cancel:${projectId}`),
          ],
        ]),
      }
    );
  } catch (err) {
    await ctx.reply(`❌ Lỗi dựng ảnh Gate 2: ${String(err)}`);
  }
});

bot.action(/^approve_g2:(.+)$/, async (ctx) => {
  const projectId = ctx.match[1];
  await ctx.answerCbQuery('Đã duyệt Gate 2! Đang đưa vào hàng đợi sản xuất...');
  const filmDir = path.join(FILMS_DIR, projectId);

  void enqueueRender(async () => {
    try {
      const metaPath = path.join(filmDir, 'meta.json');
      const meta = await readJson<Record<string, unknown>>(metaPath);
      if (!meta.gate1Approved) {
        await ctx.reply('⛔ Gate 1 chưa được duyệt.');
        return;
      }
      meta.gate2Approved = true;
      await writeJson(metaPath, meta);

      const selectedVoice =
        (ctx.chat?.id ? persisted.voices[String(ctx.chat.id)] : undefined) || 'Thiện Minh';
      await ctx.reply(
        `🎙️ Đang tổng hợp đa giọng đọc (Dẫn chuyện: **${selectedVoice}**, nhân vật giữ giọng riêng) & lồng nhạc nền...`,
        { parse_mode: 'Markdown' }
      );

    await execFileAsync(
      PYTHON_BIN,
      [
        path.join(ROOT, 'scripts', 'vieneu_tts.py'),
        path.join(filmDir, 'lines.json'),
        path.join(filmDir, 'voices'),
        '--voice',
        selectedVoice,
      ],
      { cwd: ROOT }
    );

    const plan = BotStoryPlanSchema.parse(
      await readJson(path.join(filmDir, 'story_plan.json'))
    );

    const ffmpegBin = await getFfmpegBin();
    const { stdout: mixOut } = await execFileAsync(
      PYTHON_BIN,
      [
        path.join(ROOT, 'scripts', 'postprocess_horror_audio.py'),
        filmDir,
        ffmpegBin,
        '--mood',
        plan.mood || 'warm',
      ],
      { cwd: ROOT }
    );
    const audioMeta = JSON.parse(mixOut) as {
      total_sec: number;
      vo_times: Record<string, number>;
    };

    await writeStoryJs(filmDir, plan, audioMeta.vo_times, audioMeta.total_sec);

    await ctx.reply(
      `🎬 Đang render video \`1080×1920\` (${Math.round(audioMeta.total_sec)}s, 24fps)... Đợi khoảng 1–2 phút nhé!`,
      { parse_mode: 'Markdown' }
    );

    const chrome = await findChromeShell();
    const ffDir = path.dirname(ffmpegBin);
    const rawVideo = path.join(filmDir, 'out', 'video_raw.mp4');
    const finalVideo = path.join(filmDir, 'out', `${projectId}.mp4`);

    await execFileAsync(
      'node',
      [
        'core/render/video.mjs',
        `films/${projectId}`,
        '--fps',
        '24',
        '--workers',
        '2',
        '--size',
        '1080x1920',
        '--out',
        `films/${projectId}/out/video_raw.mp4`,
      ],
      {
        cwd: LEMO_DIR,
        env: {
          ...process.env,
          PATH: `${ffDir}${path.delimiter}${process.env.PATH ?? ''}`,
          ...(chrome ? { PLAYWRIGHT_CHROME: chrome } : {}),
        },
      }
    );

    await execFileAsync(ffmpegBin, [
      '-y',
      '-i',
      rawVideo,
      '-i',
      path.join(filmDir, 'mix.wav'),
      '-filter_complex',
      '[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[aout]',
      '-map',
      '0:v',
      '-map',
      '[aout]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      finalVideo,
    ]);

    await fs.rm(rawVideo, { force: true });
    await ctx.replyWithVideo(
      { source: finalVideo },
      { caption: `✅ Hoàn thành video: *${plan.title}* (${Math.round(audioMeta.total_sec)}s)`, parse_mode: 'Markdown' }
    );
    } catch (err) {
      await ctx.reply(`❌ Lỗi sản xuất video: ${String(err)}`);
    }
  });
});

bot.action(/^edit_g1:(.+)$/, async (ctx) => {
  const projectId = ctx.match[1];
  await ctx.answerCbQuery();
  if (ctx.chat?.id) {
    editModeByChat.set(ctx.chat.id, { projectId, gate: 1 });
  }
  await ctx.reply('✏️ Bạn muốn **chỉnh sửa kịch bản** thế nào? Nhắn yêu cầu sửa ngay bên dưới nhé!');
});

bot.action(/^edit_g2:(.+)$/, async (ctx) => {
  const projectId = ctx.match[1];
  await ctx.answerCbQuery();
  if (ctx.chat?.id) {
    editModeByChat.set(ctx.chat.id, { projectId, gate: 2 });
  }
  await ctx.reply('✏️ Bạn muốn **chỉnh sửa cảnh/biểu cảm/buổi** thế nào? Nhắn yêu cầu sửa ngay bên dưới nhé!');
});

bot.action(/^cancel:(.+)$/, async (ctx) => {
  if (ctx.chat?.id) editModeByChat.delete(ctx.chat.id);
  await ctx.answerCbQuery('Đã hủy');
  await ctx.reply('🗑️ Đã hủy dự án này. Bạn cứ nhắn chủ đề mới bất cứ lúc nào!');
});

bot.launch().then(() => {
  console.log('🤖 Telegram Video Pipeline Agent is running!');
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
