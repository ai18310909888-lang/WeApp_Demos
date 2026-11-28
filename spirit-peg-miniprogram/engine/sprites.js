/**
 * 跨平台角色精灵图资源管理器
 * - 微信小程序端：通过 canvas.createImage() 加载 /assets/sprites/<id>.png
 * - 网页/H5 端：优先读取内联 DataURL（__EMBEDDED_SPRITES__），或通过 new Image() 加载
 */

const SPRITE_IDS = [
  'sword',
  'archer',
  'golem',
  'thunder',
  'elixir',
  'wolf',
  'fox',
  'boss_bear',
  'boss_frost',
  'boss_abyss'
];

const cache = {};
let initialized = false;

function registerSource(id, src, createImageFn) {
  if (!src) return;
  if (cache[id] && cache[id].src === src) return;

  const img = createImageFn();
  if (!img) return;
  const entry = { img, src, ready: false };
  img.onload = () => {
    entry.ready = true;
  };
  img.onerror = () => {
    entry.ready = false;
  };
  img.src = src;
  cache[id] = entry;
}

/**
 * 微信小程序 Canvas 2D 环境预加载本地精灵图
 */
function preloadForCanvas(canvas, basePath = '/assets/sprites') {
  if (!canvas || typeof canvas.createImage !== 'function') return;
  initialized = true;
  SPRITE_IDS.forEach((id) => {
    registerSource(id, `${basePath}/${id}.png`, () => canvas.createImage());
  });
}

/**
 * 浏览器环境加载内联或远程精灵图
 */
function preloadForBrowser(embeddedMap) {
  if (typeof Image === 'undefined') return;
  initialized = true;
  const map = embeddedMap || (typeof window !== 'undefined' && window.__EMBEDDED_SPRITES__) || null;
  SPRITE_IDS.forEach((id) => {
    const src = map && map[id] ? map[id] : null;
    if (src) {
      registerSource(id, src, () => new Image());
    }
  });
}

function getSprite(id) {
  if (!initialized && typeof window !== 'undefined' && window.__EMBEDDED_SPRITES__) {
    preloadForBrowser(window.__EMBEDDED_SPRITES__);
  }
  const entry = cache[id];
  if (entry && entry.ready) return entry.img;
  return null;
}

module.exports = {
  SPRITE_IDS,
  preloadForCanvas,
  preloadForBrowser,
  getSprite
};
