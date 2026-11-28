/**
 * 跨平台角色精灵图与场景 UI 资产管理器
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

const UI_ASSETS = {
  arena_bg: 'arena_bg.jpg',
  board_header: 'board_header.png'
};

const cache = {};
let initialized = false;

function registerSource(key, src, createImageFn) {
  if (!src) return;
  if (cache[key] && cache[key].src === src) return;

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
  cache[key] = entry;
}

function preloadForCanvas(canvas, spriteBase = '/assets/sprites', uiBase = '/assets/ui') {
  if (!canvas || typeof canvas.createImage !== 'function') return;
  initialized = true;
  SPRITE_IDS.forEach((id) => {
    registerSource(id, `${spriteBase}/${id}.png`, () => canvas.createImage());
  });
  Object.keys(UI_ASSETS).forEach((key) => {
    registerSource(`ui:${key}`, `${uiBase}/${UI_ASSETS[key]}`, () => canvas.createImage());
  });
}

function preloadForBrowser(embeddedSprites, embeddedUi) {
  if (typeof Image === 'undefined') return;
  initialized = true;
  const sMap = embeddedSprites || (typeof window !== 'undefined' && window.__EMBEDDED_SPRITES__) || null;
  const uMap = embeddedUi || (typeof window !== 'undefined' && window.__EMBEDDED_UI__) || null;
  SPRITE_IDS.forEach((id) => {
    if (sMap && sMap[id]) {
      registerSource(id, sMap[id], () => new Image());
    }
  });
  Object.keys(UI_ASSETS).forEach((key) => {
    if (uMap && uMap[key]) {
      registerSource(`ui:${key}`, uMap[key], () => new Image());
    }
  });
}

function _ensureBrowserInit() {
  if (!initialized && typeof window !== 'undefined' && (window.__EMBEDDED_SPRITES__ || window.__EMBEDDED_UI__)) {
    preloadForBrowser(window.__EMBEDDED_SPRITES__, window.__EMBEDDED_UI__);
  }
}

function getSprite(id) {
  _ensureBrowserInit();
  const entry = cache[id];
  if (entry && entry.ready) return entry.img;
  return null;
}

function getUiAsset(key) {
  _ensureBrowserInit();
  const entry = cache[`ui:${key}`];
  if (entry && entry.ready) return entry.img;
  return null;
}

module.exports = {
  SPRITE_IDS,
  UI_ASSETS,
  preloadForCanvas,
  preloadForBrowser,
  getSprite,
  getUiAsset
};
