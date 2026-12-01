#!/usr/bin/env node
/**
 * 《聚灵弹阵》本地网页版一键同步脚本（跨平台：macOS / Windows / Linux）
 *
 * 作用：
 * 1. 将 spirit-peg-miniprogram 中 13 个跨端同源的数据与核心引擎模块自动剥离注释并同步至 docs/index.html
 * 2. 将 spirit-peg-miniprogram/assets/ui/arena_bg.jpg 自动转 Base64 注入 window.__EMBEDDED_UI__.arena_bg
 * 3. 自动校验 docs/index.html 全部 <script> 语法与禁用词，防止误发布坏包
 *
 * 用法：
 *   node scripts/build_web.js
 *
 * 注：services/storage.js、services/ad.js、services/audio.js 在 docs/index.html 内含浏览器端专属适配，
 * 本脚本默认保留不覆盖；如需调整网页版外框样式或 DOM 交互，可直接编辑 docs/index.html。
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const MP_DIR = path.join(ROOT_DIR, 'spirit-peg-miniprogram');
const DOCS_HTML = path.join(ROOT_DIR, 'docs', 'index.html');

// 与微信小程序 100% 同源的 13 个核心数据与引擎模块
const SYNC_MODULES = [
  'engine/prng.js',
  'data/units.js',
  'data/pins.js',
  'data/captains.js',
  'data/levels.js',
  'data/modes.js',
  'data/daily.js',
  'services/share.js',
  'engine/sprites.js',
  'engine/physics.js',
  'engine/battle.js',
  'engine/renderer.js',
  'engine/controller.js'
];

// 网页版严禁出现的开发态或敏感文案
const BANNED_PHRASES = [
  '网页试玩版',
  '全服同题',
  '公平同题',
  '模拟激励视频（开发模式）',
  '100% 复用微信小程序'
];

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/[^\n]*/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function replaceModule(srcHtml, moduleName) {
  const marker = `__define("${moduleName}", function(module, exports, require) {`;
  const start = srcHtml.indexOf(marker);
  if (start < 0) {
    throw new Error(`在 docs/index.html 中未找到模块定义: ${moduleName}`);
  }
  const nextDef = srcHtml.indexOf('\n__define(', start + marker.length);
  const nextBoot = srcHtml.indexOf('\n    (function bootApp', start + marker.length);
  const endBound = nextDef < 0 ? nextBoot : Math.min(nextDef, nextBoot < 0 ? Infinity : nextBoot);
  const closeIdx = srcHtml.lastIndexOf('\n});', endBound);
  if (closeIdx <= start) {
    throw new Error(`无法定位模块结束位置: ${moduleName}`);
  }
  const srcPath = path.join(MP_DIR, ...moduleName.split('/'));
  const cleanCode = stripComments(fs.readFileSync(srcPath, 'utf8'));
  return (
    srcHtml.slice(0, start) +
    marker +
    '\n' +
    cleanCode +
    '\n});' +
    srcHtml.slice(closeIdx + 4)
  );
}

function main() {
  if (!fs.existsSync(DOCS_HTML)) {
    throw new Error(`未找到目标文件: ${DOCS_HTML}`);
  }

  let html = fs.readFileSync(DOCS_HTML, 'utf8');

  // 1. 同步 13 个同源数据与引擎模块
  for (const mod of SYNC_MODULES) {
    html = replaceModule(html, mod);
  }

  // 2. 同步高清 16:9 云海赤金仙宫背景图
  const arenaBgPath = path.join(MP_DIR, 'assets', 'ui', 'arena_bg.jpg');
  if (fs.existsSync(arenaBgPath)) {
    const bgDataUri = 'data:image/jpeg;base64,' + fs.readFileSync(arenaBgPath).toString('base64');
    const bgRe = /"arena_bg":"data:image\/[^"]+"/;
    if (!bgRe.test(html)) {
      throw new Error('未在 docs/index.html 中找到 window.__EMBEDDED_UI__.arena_bg');
    }
    html = html.replace(bgRe, `"arena_bg":"${bgDataUri}"`);
  }

  // 3. 校验所有内联 <script> 语法
  const scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/g;
  let match;
  let scriptCount = 0;
  while ((match = scriptRe.exec(html)) !== null) {
    scriptCount += 1;
    new Function(match[1]);
  }

  // 4. 校验禁用词
  for (const phrase of BANNED_PHRASES) {
    if (html.includes(phrase)) {
      throw new Error(`检测到网页版禁用词，请先清理: ${phrase}`);
    }
  }

  fs.writeFileSync(DOCS_HTML, html, 'utf8');
  console.log(
    `✓ 已同步 ${SYNC_MODULES.length} 个核心模块与仙宫背景至 docs/index.html` +
      `（校验 ${scriptCount} 个 <script> 块，总大小 ${(html.length / 1024).toFixed(1)} KB）`
  );
}

main();
