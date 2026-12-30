import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { ensureDir, writeJson } from '../utils/fs-helpers.js';

export const BotSettingSchema = z.enum([
  'morning',
  'dusk',
  'night-room',
  'night-street',
  'horror-closeup',
  'dawn',
]);

export const BotLineSchema = z.object({
  id: z.string(),
  text: z.string(),
  isDialogue: z.boolean().default(false),
  speaker: z.string().optional(),
  voice: z.string().optional(),
});

export const BotShotSchema = z.object({
  id: z.string(),
  badge: z.string(),
  setting: BotSettingSchema,
  walking: z.boolean().default(false),
  emotion: z
    .enum(['neutral', 'worried', 'scared', 'stern', 'shocked'])
    .default('neutral'),
  lines: z.array(BotLineSchema).min(1),
});

export const BotPaletteSchema = z
  .object({
    skyTop: z.string().default('#1E2638'),
    skyBot: z.string().default('#4B5B78'),
    ground: z.string().default('#2D323E'),
    shirtColor: z.string().default('#4D7EA8'),
    accentColor: z.string().default('#D6BE82'),
  })
  .optional();

export const BotStoryPlanSchema = z.object({
  projectId: z.string(),
  title: z.string(),
  summary: z.string(),
  mood: z.enum(['horror', 'warm', 'happy', 'inspiring']).default('warm'),
  palette: BotPaletteSchema,
  shots: z.array(BotShotSchema).min(3),
});

export type BotStoryPlan = z.infer<typeof BotStoryPlanSchema>;

export async function buildFilmFiles(
  filmDir: string,
  plan: BotStoryPlan
): Promise<void> {
  await ensureDir(filmDir);

  // 1. index.html
  await fs.writeFile(
    path.join(filmDir, 'index.html'),
    `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>${plan.title}</title>
  <style>
    html, body { margin: 0; background: #000; overflow: hidden; }
    canvas { display: block; width: 1080px; height: 1920px; }
  </style>
</head>
<body>
  <canvas id="cv" width="1080" height="1920"></canvas>
  <script type="module" src="main.js"></script>
</body>
</html>
`,
    'utf-8'
  );

  // 2. main.js
  await fs.writeFile(
    path.join(filmDir, 'main.js'),
    `import { DUR, shotAt } from './story.js';
import { drawScene } from './scene.js';
import { drawOverlay } from './ui.js';

const cv = document.getElementById('cv');
const g = cv.getContext('2d');

let durs = {};
try {
  durs = await (await fetch('voices/dur.json')).json();
} catch {
  durs = {};
}

window.DUR = DUR;
window.render = (t) => {
  const shot = shotAt(t);
  drawScene(g, t, shot);
  drawOverlay(g, t, shot, durs);
};
window.READY = true;
`,
    'utf-8'
  );

  // 3. Preliminary story.js (updated with exact VieNeu timings before render)
  let cursor = 0.6;
  const preliminaryVoTimes: Record<string, number> = {};
  for (const shot of plan.shots) {
    for (const line of shot.lines) {
      preliminaryVoTimes[line.id] = Number(cursor.toFixed(2));
      cursor += 7.0;
    }
  }
  await writeStoryJs(filmDir, plan, preliminaryVoTimes, Number((cursor + 1.5).toFixed(2)));

  // 4. ui.js (Crisp Vietnamese Typography + TikTok Safe-Zone)
  await fs.writeFile(
    path.join(filmDir, 'ui.js'),
    `import { VO, SHOTS } from './story.js';
const W = 1080, H = 1920;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

function wrap(g, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) {
    const n = cur ? cur + ' ' + w : w;
    if (g.measureText(n).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = n;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawOverlay(g, t, shot, durs) {
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 58px "Segoe UI", system-ui, sans-serif';
  g.lineWidth = 10;
  g.strokeStyle = '#141210';
  g.fillStyle = '#FFFDF5';
  const title = ${JSON.stringify(plan.title)};
  g.strokeText(title, W / 2, 180);
  g.fillText(title, W / 2, 180);

  if (shot?.badge) {
    g.font = '700 28px "Segoe UI", system-ui, sans-serif';
    const bw = g.measureText(shot.badge).width + 44;
    g.fillStyle = 'rgba(18, 20, 28, 0.85)';
    g.strokeStyle = '#D6BE82';
    g.lineWidth = 2.5;
    g.fillRect(W / 2 - bw / 2, 232, bw, 46);
    g.strokeRect(W / 2 - bw / 2, 232, bw, 46);
    g.fillStyle = '#F2DCA0';
    g.fillText(shot.badge, W / 2, 255);
  }
  g.restore();

  for (const v of VO) {
    const d = durs[v.id] || 6.5;
    const a = ss(seg(t, v.t - 0.15, v.t + 0.15)) * (1 - ss(seg(t, v.t + d + 0.15, v.t + d + 0.35)));
    if (a <= 0) continue;

    if (v.dlg) {
      const bw = 936, bh = 250, x = (W - bw) / 2, y = H - bh - 270;
      g.save();
      g.globalAlpha = a;
      g.fillStyle = 'rgba(14, 16, 26, 0.92)';
      g.fillRect(x, y, bw, bh);
      g.strokeStyle = '#D6BE82';
      g.lineWidth = 3;
      g.strokeRect(x, y, bw, bh);
      g.font = '700 32px "Segoe UI", system-ui, sans-serif';
      const nw = g.measureText(v.who || 'Nhân vật').width + 48;
      g.fillStyle = '#141622';
      g.fillRect(x + 28, y - 24, nw, 46);
      g.strokeRect(x + 28, y - 24, nw, 46);
      g.fillStyle = '#F2DCA0';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(v.who || 'Nhân vật', x + 52, y - 1);
      g.font = '600 35px "Segoe UI", system-ui, sans-serif';
      g.fillStyle = '#FFFFFF';
      wrap(g, v.sub, bw - 80).forEach((line, i) => g.fillText(line, x + 40, y + 66 + i * 48));
      g.restore();
    } else {
      g.save();
      g.globalAlpha = a;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.font = '700 40px "Segoe UI", system-ui, sans-serif';
      const lines = wrap(g, v.sub, W - 160);
      const lineH = 52;
      const baseY = H - 280 - (lines.length - 1) * lineH;
      g.lineWidth = 9;
      g.strokeStyle = '#121010';
      g.fillStyle = '#FFFFFF';
      lines.forEach((line, i) => {
        const ly = baseY + i * lineH;
        g.strokeText(line, W / 2, ly);
        g.fillText(line, W / 2, ly);
      });
      g.restore();
    }
  }

  let fade = 0;
  for (const s of SHOTS) {
    if (s.a > 0) {
      if (t < s.a && t > s.a - 0.25) fade = Math.max(fade, ss((t - (s.a - 0.25)) / 0.25));
      if (t >= s.a && t < s.a + 0.25) fade = Math.max(fade, 1 - ss((t - s.a) / 0.25));
    }
  }
  if (fade > 0) { g.fillStyle = \`rgba(0,0,0,\${fade})\`; g.fillRect(0, 0, W, H); }
}
`,
    'utf-8'
  );

  // 5. scene.js (2D Flat Vector Cartoon Engine supporting all 6 settings)
  await fs.writeFile(
    path.join(filmDir, 'scene.js'),
    `const OUTLINE = '#171412';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

function drawCharacter(g, { x, y, scale = 1.95, t = 0, shirt = '#4D7EA8', emotion = 'neutral', walking = false, facing = 1 }) {
  const blink = t % 3.6 < 0.12;
  const stride = walking ? Math.sin(t * 9) : 0;
  const breathe = walking ? Math.abs(Math.sin(t * 9)) * 5 : Math.sin(t * 2.4) * 3;
  const shiver = emotion === 'scared' ? Math.sin(t * 38) * 3.5 : 0;

  g.save();
  g.translate(x + shiver, y);
  g.scale(scale * facing, scale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = 4;
  g.strokeStyle = OUTLINE;

  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.ellipse(0, 172, 48, 10, 0, 0, Math.PI * 2); g.fill();

  for (const [lx, dir] of [[-14, 1], [14, -1]]) {
    g.save();
    g.translate(lx, 58);
    g.rotate(stride * 0.28 * dir);
    g.fillStyle = '#262E3D';
    g.fillRect(-10, 0, 19, 104); g.strokeRect(-10, 0, 19, 104);
    g.fillStyle = '#2B2424';
    g.beginPath(); g.ellipse(0, 107, 16, 8, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();
  }

  g.translate(0, breathe);
  g.fillStyle = shirt;
  g.beginPath(); g.roundRect(-30, -36, 60, 98, 14); g.fill(); g.stroke();

  g.fillStyle = '#E0AF8A';
  g.fillRect(-10, -54, 20, 20); g.strokeRect(-10, -54, 20, 20);
  g.beginPath(); g.roundRect(-36, -134, 72, 84, 34); g.fill(); g.stroke();

  g.fillStyle = '#221E1C';
  g.beginPath();
  g.moveTo(-38, -100); g.bezierCurveTo(-40, -144, 40, -144, 38, -100);
  g.bezierCurveTo(20, -118, -20, -118, -38, -100);
  g.closePath(); g.fill(); g.stroke();

  if (blink && emotion !== 'shocked') {
    g.beginPath(); g.moveTo(-21, -92); g.lineTo(-7, -92); g.moveTo(7, -92); g.lineTo(21, -92); g.stroke();
  } else {
    const r = emotion === 'scared' || emotion === 'shocked' ? 9 : 6.5;
    for (const ex of [-14, 14]) {
      g.fillStyle = '#FFFFFF';
      g.beginPath(); g.ellipse(ex, -92, 7.5, r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = OUTLINE;
      g.beginPath(); g.arc(ex + 1, -92, 3, 0, Math.PI * 2); g.fill();
    }
  }
  g.beginPath(); g.moveTo(-10, -64); g.lineTo(10, -64); g.stroke();
  g.restore();
}

export function drawScene(g, t, shot) {
  const s = shot?.setting || 'night-room';
  if (s === 'horror-closeup') {
    g.fillStyle = '#07090D'; g.fillRect(0, 0, 1080, 1920);
    const jx = Math.sin(t * 27) * 5, jy = Math.cos(t * 33) * 4;
    g.strokeStyle = OUTLINE; g.lineWidth = 7;
    g.fillStyle = '#D5D8DC';
    g.beginPath(); g.ellipse(540 + jx, 860 + jy, 230, 290, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    for (const ex of [435, 645]) {
      g.fillStyle = '#121218'; g.beginPath(); g.ellipse(ex + jx, 790 + jy, 60, 48, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FF3B3B'; g.beginPath(); g.arc(ex + jx, 790 + jy, 9, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#120406';
    g.beginPath(); g.moveTo(400 + jx, 970 + jy); g.quadraticCurveTo(540 + jx, 1120 + jy, 680 + jx, 970 + jy); g.fill(); g.stroke();
    return;
  }

  const skies = {
    morning: ['#5A9BD4', '#D7E8F5', '#6E737B'],
    dusk: ['#3D2645', '#E89554', '#4B3C42'],
    'night-room': ['#121620', '#1E2434', '#161922'],
    'night-street': ['#090D16', '#182133', '#141720'],
    dawn: ['#5E7C99', '#CBD8E2', '#7A7874'],
  };
  const [top, mid, ground] =
    s === 'dusk' || s === 'morning' || s === 'dawn'
      ? skies[s]
      : ${JSON.stringify([
          plan.palette?.skyTop ?? '#121620',
          plan.palette?.skyBot ?? '#1E2434',
          plan.palette?.ground ?? '#161922',
        ])};
  const bg = g.createLinearGradient(0, 0, 0, 1440);
  bg.addColorStop(0, top); bg.addColorStop(1, mid);
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1440);

  if (s === 'dusk' || s === 'morning' || s === 'dawn') {
    g.fillStyle = s === 'dusk' ? 'rgba(255,215,140,0.78)' : 'rgba(255,250,220,0.7)';
    g.beginPath(); g.arc(760, 740, 110, 0, Math.PI * 2); g.fill();
  }

  g.strokeStyle = OUTLINE; g.lineWidth = 4;
  g.fillStyle = ground; g.fillRect(0, 1440, 1080, 480); g.strokeRect(0, 1440, 1080, 480);

  const cx = shot?.walking ? 200 + ss(seg(t, shot.a, shot.b)) * 580 : 540;
  drawCharacter(g, { x: cx, y: 1125, t, shirt: ${JSON.stringify(plan.palette?.shirtColor ?? '#4D7EA8')}, emotion: shot?.emotion || 'neutral', walking: Boolean(shot?.walking) });
}
`,
    'utf-8'
  );

  await writeJson(path.join(filmDir, 'story_plan.json'), plan);
}

export async function writeStoryJs(
  filmDir: string,
  plan: BotStoryPlan,
  voTimes: Record<string, number>,
  totalSec: number
): Promise<void> {
  const shots: Array<{ id: string; a: number; b: number; badge: string; setting: string; walking: boolean; emotion: string }> = [];
  const voList: Array<{ id: string; t: number; dlg?: boolean; who?: string; sub: string }> = [];

  for (let i = 0; i < plan.shots.length; i++) {
    const sh = plan.shots[i];
    const firstLine = sh.lines[0];
    const nextShotFirstLine = plan.shots[i + 1]?.lines[0];
    const a = i === 0 ? 0 : Math.max(0, (voTimes[firstLine.id] ?? 0) - 0.35);
    const b = nextShotFirstLine
      ? Math.max(a + 1, (voTimes[nextShotFirstLine.id] ?? a + 5) - 0.35)
      : totalSec;

    shots.push({
      id: sh.id,
      a: Number(a.toFixed(2)),
      b: Number(b.toFixed(2)),
      badge: sh.badge,
      setting: sh.setting,
      walking: sh.walking,
      emotion: sh.emotion,
    });

    for (const line of sh.lines) {
      voList.push({
        id: line.id,
        t: voTimes[line.id] ?? 0,
        ...(line.isDialogue ? { dlg: true, who: line.speaker || 'Nhân vật' } : {}),
        sub: line.text,
      });
    }
  }

  const content = `export const DUR = ${totalSec};
export const SHOTS = ${JSON.stringify(shots, null, 2)};
export const VO = ${JSON.stringify(voList, null, 2)};
export const shotAt = (t) => SHOTS.find((s) => t >= s.a && t < s.b) || SHOTS[SHOTS.length - 1];
`;
  await fs.writeFile(path.join(filmDir, 'story.js'), content, 'utf-8');
}
