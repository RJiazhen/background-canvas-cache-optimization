/**
 * 将文章中的图表独立 HTML 渲染为 PNG 截图。
 *
 * 用法：
 *   node scripts/render-charts.mjs
 *
 * 依赖本机已安装的 Chrome / Chromium（可通过 CHROME_PATH 指定可执行文件路径）。
 * 每个图表的尺寸在 HTML 的 <meta name="render-size" content="宽x高"> 中声明，
 * 截图使用 2x 设备像素比输出，便于在文章页面中高清显示。
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHARTS_DIR = path.join(REPO_ROOT, "scripts", "charts");
const ASSETS_DIR = path.join(REPO_ROOT, "background-canvas-cache-optimization.assets");
// 与 scripts/charts/*.html 中 .chart 的 padding 和背景色保持一致的截图底色。
const SCREENSHOT_BACKGROUND = "f5f5f5";

// 图表 HTML 与输出 PNG 的对应关系；文件名与文章中的 Markdown 图片引用保持一致。
// segmented-comparison.html 使用 10–30000 μs 对数横轴（宽 1326 px），仅保留 60fps 窗口
// 的标注与虚线：16670 μs 按 log10(16670) 映射到横轴 1228.68 px，标注位于该处；
// rows 内的虚线再加上方案名列宽 128 px 与列间距 10 px，left = 1228.68 + 138 = 1366.68 px，
// 使虚线穿过三根柱子并与标注垂直对齐。
const CHARTS = [
  { html: "zoom-bar-chart.html", png: "zoom-bar-chart.png" },
  { html: "segmented-comparison.html", png: "segmented-comparison.png" },
];

/**
 * 查找本机可用的 Chrome / Chromium 可执行文件。
 * 优先使用环境变量 CHROME_PATH，其次按常见安装路径查找；找不到时抛出错误。
 */
function findChromeExecutable() {
  const envPath = process.env.CHROME_PATH;
  if (envPath && existsSync(envPath)) return envPath;

  const candidates =
    process.platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ]
      : process.platform === "win32"
        ? [
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
          ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  throw new Error(
    "找不到 Chrome / Chromium，请先安装浏览器或通过 CHROME_PATH 指定可执行文件路径。",
  );
}

/**
 * 从图表 HTML 中读取 <meta name="render-size" content="宽x高"> 声明的渲染尺寸。
 * 缺少该声明或格式不正确时抛出错误。
 */
function readRenderSize(htmlPath) {
  const html = readFileSync(htmlPath, "utf8");
  const match = html.match(/<meta\s+name="render-size"\s+content="(\d+)x(\d+)"/);
  if (!match) throw new Error(`图表缺少 render-size 声明: ${htmlPath}`);
  return { width: Number(match[1]), height: Number(match[2]) };
}

/**
 * 用无头 Chrome 渲染单个图表 HTML 并输出 PNG 到文章的资源目录。
 * 使用临时用户数据目录避免并发或已有 Chrome 实例导致的启动失败，完成后清理临时目录。
 */
function renderChart(chromePath, chart) {
  const htmlPath = path.join(CHARTS_DIR, chart.html);
  const outputPath = path.join(ASSETS_DIR, chart.png);
  const { width, height } = readRenderSize(htmlPath);
  const profileDir = mkdtempSync(path.join(tmpdir(), "render-charts-"));

  const args = [
    "--headless=new",
    "--hide-scrollbars",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    `--default-background-color=${SCREENSHOT_BACKGROUND}`,
    "--force-device-scale-factor=2",
    `--window-size=${width},${height}`,
    `--user-data-dir=${profileDir}`,
    `--screenshot=${outputPath}`,
    pathToFileURL(htmlPath).href,
  ];

  try {
    execFileSync(chromePath, args, { stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const stderr =
      error && typeof error === "object" && "stderr" in error ? String(error.stderr) : "";
    throw new Error(`渲染失败: ${chart.html}\n${stderr || String(error)}`);
  } finally {
    rmSync(profileDir, { recursive: true, force: true });
  }

  console.log(`✓ ${chart.png} (${width * 2}×${height * 2} px)`);
}

/**
 * 渲染全部图表到文章资源目录。
 */
function main() {
  const chromePath = findChromeExecutable();
  mkdirSync(ASSETS_DIR, { recursive: true });
  for (const chart of CHARTS) {
    renderChart(chromePath, chart);
  }
  console.log(`已生成 ${CHARTS.length} 张图表，输出目录: ${ASSETS_DIR}`);
}

main();
