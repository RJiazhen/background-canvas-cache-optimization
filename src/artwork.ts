/**
 * 程序化海报素材与海报墙布局模型。
 * 不依赖任何图片文件，离线直接打开即可生成所有演示用图。
 */
import { CONFIG, hexA, mulberry32 } from "./config";
import { getContext2d } from "./dom";
import type { Model, Poster, PosterSpec, Row } from "./types";

// 16 张程序化生成的海报，覆盖竖版、方版和横版三种比例。
export const POSTER_SPECS: PosterSpec[] = [
  {
    id: "p0",
    aspect: 0.75,
    title: "39",
    sub: "HATSUNE MIKU",
    colors: ["#052e3f", "#0e7490", "#67e8f9", "#ecfeff"],
  },
  {
    id: "p1",
    aspect: 4 / 3,
    title: "ELECTRIC",
    sub: "LIVE 2026",
    colors: ["#1e1b4b", "#7c3aed", "#f472b6", "#fdf4ff"],
  },
  {
    id: "p2",
    aspect: 0.75,
    title: "SNOW",
    sub: "WINTER TOUR",
    colors: ["#0f172a", "#0369a1", "#bae6fd", "#f8fafc"],
  },
  {
    id: "p3",
    aspect: 1,
    title: "RHYTHM",
    sub: "BEAT & VOICE",
    colors: ["#2e1065", "#be185d", "#fda4af", "#fff1f2"],
  },
  {
    id: "p4",
    aspect: 0.75,
    title: "NEON",
    sub: "CITY NIGHT",
    colors: ["#042f2e", "#0f766e", "#5eead4", "#f0fdfa"],
  },
  {
    id: "p5",
    aspect: 4 / 3,
    title: "FUTURE",
    sub: "SOUND ARCHIVE",
    colors: ["#172554", "#1d4ed8", "#93c5fd", "#eff6ff"],
  },
  {
    id: "p6",
    aspect: 0.75,
    title: "MIRAI",
    sub: "DIGITAL STAR",
    colors: ["#3b0764", "#a21caf", "#f0abfc", "#fdf4ff"],
  },
  {
    id: "p7",
    aspect: 4 / 3,
    title: "39 LIVE",
    sub: "THANK YOU",
    colors: ["#431407", "#c2410c", "#fdba74", "#fff7ed"],
  },
  {
    id: "p8",
    aspect: 0.75,
    title: "STAR",
    sub: "SKY HIGH",
    colors: ["#082f49", "#0284c7", "#7dd3fc", "#f0f9ff"],
  },
  {
    id: "p9",
    aspect: 1,
    title: "PULSE",
    sub: "BEAT DROP",
    colors: ["#4a044e", "#a21caf", "#f5d0fe", "#fdf4ff"],
  },
  {
    id: "p10",
    aspect: 4 / 3,
    title: "GLOW",
    sub: "NIGHT PARADE",
    colors: ["#14532d", "#15803d", "#bbf7d0", "#f0fdf4"],
  },
  {
    id: "p11",
    aspect: 0.75,
    title: "ECHO",
    sub: "SOUND WAVE",
    colors: ["#3f1d0b", "#b45309", "#fde68a", "#fffbeb"],
  },
  {
    id: "p12",
    aspect: 0.75,
    title: "AURORA",
    sub: "POLAR NIGHT",
    colors: ["#022c22", "#059669", "#6ee7b7", "#ecfdf5"],
  },
  {
    id: "p13",
    aspect: 4 / 3,
    title: "ORBIT",
    sub: "DEEP SPACE",
    colors: ["#1e1b4b", "#4338ca", "#a5b4fc", "#eef2ff"],
  },
  {
    id: "p14",
    aspect: 1,
    title: "PRISM",
    sub: "COLOR WAVE",
    colors: ["#4c0519", "#e11d48", "#fda4af", "#fff1f2"],
  },
  {
    id: "p15",
    aspect: 0.75,
    title: "DAWN",
    sub: "FIRST LIGHT",
    colors: ["#451a03", "#d97706", "#fcd34d", "#fffbeb"],
  },
];

/**
 * 生成 ROW_COUNT 行、每行 ROW_POSTER_COUNT 个副本的海报 id 序列。
 * 同一张海报在不同行里复用同一个单格缓存，行内顺序按步长错开，保证画面不重复。
 */
function buildRowPosterIds(): string[][] {
  const ids = POSTER_SPECS.map((spec) => spec.id);
  const rows: string[][] = [];
  for (let row = 0; row < CONFIG.ROW_COUNT; row++) {
    const entries: string[] = [];
    for (let col = 0; col < CONFIG.ROW_POSTER_COUNT; col++) {
      entries.push(ids[(row * 5 + col * 3) % ids.length]);
    }
    rows.push(entries);
  }
  return rows;
}

const ROW_POSTER_IDS = buildRowPosterIds();

/** 生成一张程序化海报位图，尺寸按 960 px 高输出。 */
export function createPosterImage(spec: PosterSpec, index: number): HTMLCanvasElement {
  const height = 960;
  const width = Math.round(height * spec.aspect);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = getContext2d(canvas);
  const rnd = mulberry32(1000 + index * 97);
  const [bg0, bg1, accent, light] = spec.colors;

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, bg0);
  bg.addColorStop(1, bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 半透明大圆，形成前后景层次。
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * width, rnd() * height * 0.7, height * (0.18 + rnd() * 0.22), 0, Math.PI * 2);
    ctx.fillStyle = hexA(accent, 0.1 + rnd() * 0.1);
    ctx.fill();
  }

  // 斜向条纹带。
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 7 - rnd() * 0.3);
  const span = Math.max(width, height) * 1.4;
  for (let i = -6; i <= 6; i++) {
    if (rnd() < 0.35) continue;
    ctx.fillStyle =
      i % 2 === 0 ? hexA(light, 0.1 + rnd() * 0.12) : hexA(accent, 0.16 + rnd() * 0.16);
    ctx.fillRect(-span / 2, i * height * 0.09, span, 12 + rnd() * 28);
  }
  ctx.restore();

  // 三条正弦波线。
  ctx.lineWidth = Math.max(2, height * 0.004);
  ctx.strokeStyle = hexA(light, 0.55);
  for (let wave = 0; wave < 3; wave++) {
    ctx.beginPath();
    const baseY = height * (0.28 + wave * 0.07);
    for (let x = 0; x <= width; x += 8) {
      const y =
        baseY + Math.sin((x / width) * Math.PI * (3 + wave) + index + wave) * height * 0.035;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 散落的亮点。
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * width, rnd() * height * 0.75, 1 + rnd() * 3, 0, Math.PI * 2);
    ctx.fillStyle = hexA(light, 0.25 + rnd() * 0.45);
    ctx.fill();
  }

  // 底部压暗，保证标题可读。
  const shade = ctx.createLinearGradient(0, height * 0.52, 0, height);
  shade.addColorStop(0, "rgba(2,6,23,0)");
  shade.addColorStop(1, "rgba(2,6,23,0.82)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, height * 0.52, width, height * 0.48);

  // 细边框与右上角编号。
  const pad = width * 0.075;
  ctx.strokeStyle = hexA(light, 0.35);
  ctx.lineWidth = Math.max(1, height * 0.003);
  ctx.strokeRect(width * 0.045, height * 0.035, width * 0.91, height * 0.93);
  ctx.fillStyle = hexA(light, 0.85);
  ctx.font = "700 " + Math.round(height * 0.045) + "px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(String(index + 1).padStart(2, "0"), width - pad, height * 0.065);

  // 左下角标题与副标题。
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f8fafc";
  ctx.font =
    "800 " +
    Math.round(Math.min(width * 0.17, height * 0.115)) +
    'px "Avenir Next", "Helvetica Neue", system-ui, sans-serif';
  ctx.fillText(spec.title, pad, height - pad - height * 0.055);
  ctx.fillStyle = hexA(light, 0.75);
  ctx.font = "600 " + Math.round(height * 0.03) + "px system-ui, sans-serif";
  ctx.fillText(spec.sub, pad, height - pad);

  return canvas;
}

/** 生成所有海报母图和按配置行列数循环滚动的布局数据；不预先生成分档源图。 */
export function createModel(): Model {
  const images = new Map<string, HTMLCanvasElement>();
  const postersById = new Map<string, Poster>();
  POSTER_SPECS.forEach((spec, index) => {
    images.set(spec.id, createPosterImage(spec, index));
    postersById.set(spec.id, {
      id: spec.id,
      aspect: spec.aspect,
      order: index,
      title: spec.title,
      width: spec.aspect * CONFIG.ROW_HEIGHT,
    });
  });

  const rows: Row[] = ROW_POSTER_IDS.map((ids, rowIndex) => {
    let x = 0;
    const posters = ids.map((id) => {
      const base = postersById.get(id);
      if (base === undefined) throw new Error("Unknown poster id: " + id);
      const width = base.width;
      const poster = { id: base.id, aspect: base.aspect, order: base.order, width, x };
      x += width + CONFIG.POSTER_GAP;
      return poster;
    });
    return {
      index: rowIndex,
      posters,
      period: x,
      direction: rowIndex % 2 === 0 ? 1 : -1,
      phase: rowIndex * 180,
      centerY: (rowIndex - (ROW_POSTER_IDS.length - 1) / 2) * (CONFIG.ROW_HEIGHT + CONFIG.ROW_GAP),
    };
  });

  return { images, postersById, rows, specs: POSTER_SPECS };
}
