/**
 * 跨平台国风音频服务（背景音乐 BGM + 全套交互/战斗音效）
 * - 微信小程序端：wx.createInnerAudioContext 播放 /assets/audio/*.wav
 * - 浏览器端：Web Audio API 实时合成国风五声古筝旋律与音效（零额外加载）
 */

const MUTE_KEY = 'spirit_peg_muted_v1';

const PENTATONIC_FREQ = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];
const BGM_MELODY = [
  587.33, 739.99, 880.0, 739.99, 659.25, 587.33, 493.88, 440.0,
  587.33, 659.25, 739.99, 880.0, 987.77, 880.0, 739.99, 0,
  880.0, 739.99, 659.25, 587.33, 659.25, 739.99, 880.0, 659.25,
  587.33, 493.88, 440.0, 493.88, 587.33, 659.25, 587.33, 0
];
const BGM_BASS = [293.66, 220.0, 246.94, 220.0, 293.66, 220.0, 246.94, 220.0];

const SFX_FILES = {
  place: '/assets/audio/place.wav',
  peg_hit: '/assets/audio/peg_hit.wav',
  special_hit: '/assets/audio/special_hit.wav',
  cup_normal: '/assets/audio/cup_normal.wav',
  cup_jackpot: '/assets/audio/cup_jackpot.wav',
  charge: '/assets/audio/charge.wav',
  skill: '/assets/audio/skill.wav',
  victory: '/assets/audio/victory.wav',
  defeat: '/assets/audio/defeat.wav'
};

let muted = false;
let wxBgmCtx = null;
const wxSfxPool = {};
let lastPegSoundAt = 0;

// 浏览器端 Web Audio 状态
let webCtx = null;
let webBgmTimer = null;
let webBgmStep = 0;
let bgmWanted = false;

function initMuteState() {
  if (typeof wx !== 'undefined' && wx.getStorageSync) {
    try {
      const saved = wx.getStorageSync(MUTE_KEY);
      if (typeof saved === 'boolean') muted = saved;
    } catch (e) {}
  }
}
initMuteState();

function isWeChatAudio() {
  return typeof wx !== 'undefined' && typeof wx.createInnerAudioContext === 'function';
}

function getWebAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!webCtx) {
    try {
      webCtx = new Ctor();
    } catch (e) {
      return null;
    }
  }
  if (webCtx.state === 'suspended') {
    webCtx.resume().catch(() => {});
  }
  return webCtx;
}

function webPluck(freq, dur, vol = 0.16, delay = 0) {
  const ctx = getWebAudioCtx();
  if (!ctx || !freq) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t0);
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, t0);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.32, t0);
  g2.gain.exponentialRampToValueAtTime(0.01, t0 + dur * 0.65);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(gain);
  osc2.connect(g2);
  g2.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t0);
  osc2.start(t0);
  osc.stop(t0 + dur + 0.02);
  osc2.stop(t0 + dur + 0.02);
}

function webDrum(vol = 0.28) {
  const ctx = getWebAudioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, t0);
  osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.28);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.34);
}

function isMuted() {
  return muted;
}

function setMuted(val) {
  muted = Boolean(val);
  if (typeof wx !== 'undefined' && wx.setStorageSync) {
    try {
      wx.setStorageSync(MUTE_KEY, muted);
    } catch (e) {}
  }
  if (muted) {
    stopBgm(false);
  } else if (bgmWanted) {
    startBgm();
  }
  return muted;
}

function toggleMute() {
  return setMuted(!muted);
}

function startBgm() {
  bgmWanted = true;
  if (muted) return;

  if (isWeChatAudio()) {
    if (!wxBgmCtx) {
      wxBgmCtx = wx.createInnerAudioContext();
      wxBgmCtx.src = '/assets/audio/bgm.wav';
      wxBgmCtx.loop = true;
      wxBgmCtx.volume = 0.34;
      wxBgmCtx.obeyMuteSwitch = false;
    }
    try {
      wxBgmCtx.play();
    } catch (e) {}
    return;
  }

  // 浏览器端：若尚未解锁则等待并立即 resume，一旦 running 立即开播五声古筝 BGM
  const ctx = getWebAudioCtx();
  if (!ctx) return;

  const ensureLoop = () => {
    if (muted || !bgmWanted || webBgmTimer) return;
    const playStep = () => {
      if (muted || !bgmWanted) return;
      if (webCtx && webCtx.state === 'suspended') {
        webCtx.resume().catch(() => {});
        return;
      }
      const note = BGM_MELODY[webBgmStep % BGM_MELODY.length];
      if (note > 0) webPluck(note, 0.55, 0.058);
      if (webBgmStep % 4 === 0) {
        const bass = BGM_BASS[(webBgmStep / 4) % BGM_BASS.length];
        webPluck(bass, 0.95, 0.048);
      }
      webBgmStep = (webBgmStep + 1) % BGM_MELODY.length;
    };
    playStep();
    webBgmTimer = setInterval(playStep, 300);
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(() => ensureLoop()).catch(() => {});
  } else {
    ensureLoop();
  }
}

function unlockWebAudio() {
  if (isWeChatAudio() || muted) return false;
  const ctx = getWebAudioCtx();
  if (!ctx) return false;
  bgmWanted = true;
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      if (!muted && bgmWanted) startBgm();
    }).catch(() => {});
    return false;
  }
  startBgm();
  return true;
}

function stopBgm(clearWanted = true) {
  if (clearWanted) bgmWanted = false;
  if (wxBgmCtx) {
    try {
      wxBgmCtx.pause();
    } catch (e) {}
  }
  if (webBgmTimer) {
    clearInterval(webBgmTimer);
    webBgmTimer = null;
  }
}

function playSfx(name, opts) {
  if (muted) return;
  const now = Date.now();
  if (name === 'peg_hit') {
    if (now - lastPegSoundAt < 45) return;
    lastPegSoundAt = now;
  }

  if (isWeChatAudio()) {
    const src = SFX_FILES[name];
    if (!src) return;
    let ctx = wxSfxPool[name];
    if (!ctx) {
      ctx = wx.createInnerAudioContext();
      ctx.src = src;
      ctx.volume = name === 'peg_hit' ? 0.45 : 0.65;
      ctx.obeyMuteSwitch = false;
      wxSfxPool[name] = ctx;
    }
    try {
      ctx.stop();
      ctx.seek(0);
      ctx.play();
    } catch (e) {}
    return;
  }

  // 浏览器 Web Audio 实时音效
  if (!getWebAudioCtx()) return;
  if (bgmWanted && !webBgmTimer) startBgm();

  if (name === 'place') {
    webPluck(880, 0.12, 0.14);
  } else if (name === 'peg_hit') {
    const row = (opts && typeof opts.row === 'number') ? opts.row : 2;
    const freq = PENTATONIC_FREQ[Math.max(0, Math.min(PENTATONIC_FREQ.length - 1, row))];
    webPluck(freq, 0.11, 0.12);
  } else if (name === 'special_hit') {
    webPluck(739.99, 0.22, 0.15, 0);
    webPluck(1174.66, 0.24, 0.15, 0.04);
  } else if (name === 'cup_normal') {
    webPluck(587.33, 0.2, 0.15, 0);
    webPluck(880.0, 0.24, 0.16, 0.05);
  } else if (name === 'cup_jackpot') {
    [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => webPluck(f, 0.42, 0.18, idx * 0.055));
  } else if (name === 'charge') {
    webDrum(0.28);
    webPluck(587.33, 0.35, 0.14, 0.08);
    webPluck(880.0, 0.4, 0.15, 0.14);
  } else if (name === 'skill') {
    [440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => webPluck(f, 0.35, 0.16, idx * 0.04));
  } else if (name === 'victory') {
    [587.33, 659.25, 739.99, 880.0, 1174.66].forEach((f, idx) => webPluck(f, 0.42, 0.18, idx * 0.08));
  } else if (name === 'defeat') {
    [440.0, 369.99, 329.63, 293.66].forEach((f, idx) => webPluck(f, 0.4, 0.16, idx * 0.1));
  }
}

module.exports = {
  isMuted,
  setMuted,
  toggleMute,
  startBgm,
  stopBgm,
  unlockWebAudio,
  playSfx
};
