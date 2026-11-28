/**
 * 跨平台奇幻国风音频服务（4 声部冒险配乐 BGM + 马林巴清脆弹珠音效）
 * - 微信小程序端：wx.createInnerAudioContext 播放 /assets/audio/*.wav
 * - 浏览器端：Web Audio API 多轨低通滤波 + 空间混响实时合成（鲁特琴/古筝 + 竖琴琶音 + 副歌长笛 + 轻快行军鼓点）
 */

const MUTE_KEY = 'spirit_peg_muted_v1';

// 撞钉清脆马林巴上行 D 大调音阶
const MARIMBA_SCALE = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

// 音名频率表（D 大调奇幻冒险编曲）
const N = {
  _: 0,
  D2: 73.42, E2: 82.41, Fs2: 92.50, G2: 98.00, A2: 110.00, B2: 123.47,
  D3: 146.83, E3: 164.81, Fs3: 185.00, G3: 196.00, A3: 220.00, B3: 246.94, Cs4: 277.18,
  D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.00, A4: 440.00, B4: 493.88, Cs5: 554.37,
  D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77
};

// 16 小节 × 4 个八分音符（64 步，124 BPM，A 段轻快冒险 + B 段昂扬副歌）
const MELODY_64 = [
  // A 段：轻快抓耳的冒险主题（D - A - Bm - F#m - G - D - G - A）
  N.Fs4, N.A4, N.D5, N.A4,   N.E4, N.A4, N.Cs5, N.A4,
  N.D4, N.Fs4, N.B4, N.A4,   N.Fs4, N.A4, N.Cs5, N._,
  N.G4, N.B4, N.D5, N.B4,    N.Fs4, N.A4, N.D5, N.A4,
  N.G4, N.A4, N.B4, N.G4,    N.A4, N.Cs5, N.E5, N._,
  // B 段：情绪上扬的奇幻副歌（G - A - D - Bm - G - A - D - D）
  N.B4, N.D5, N.G5, N.Fs5,   N.E5, N.Cs5, N.A4, N.E5,
  N.Fs5, N.E5, N.D5, N.A4,   N.B4, N.D5, N.Fs5, N.D5,
  N.G4, N.B4, N.D5, N.B4,    N.A4, N.Cs5, N.E5, N.Cs5,
  N.D5, N.Fs5, N.A5, N.Fs5,  N.D5, N._, N.A4, N._
];

// 每 4 步换一个和弦（共 16 小节，对应温暖竖琴分解琶音 + 低音贝斯）
const CHORDS_16 = [
  { bass: N.D3, arp: [N.D4, N.Fs4, N.A4, N.Fs4] },
  { bass: N.A2, arp: [N.A3, N.Cs4, N.E4, N.Cs4] },
  { bass: N.B2, arp: [N.B3, N.D4, N.Fs4, N.D4] },
  { bass: N.Fs2, arp: [N.Fs3, N.A3, N.Cs4, N.A3] },
  { bass: N.G2, arp: [N.G3, N.B3, N.D4, N.B3] },
  { bass: N.D3, arp: [N.D4, N.Fs4, N.A4, N.Fs4] },
  { bass: N.G2, arp: [N.G3, N.B3, N.D4, N.B3] },
  { bass: N.A2, arp: [N.A3, N.Cs4, N.E4, N.E4] },
  // B 段副歌和弦
  { bass: N.G2, arp: [N.G3, N.B3, N.D4, N.G4] },
  { bass: N.A2, arp: [N.A3, N.Cs4, N.E4, N.A4] },
  { bass: N.D3, arp: [N.D4, N.Fs4, N.A4, N.D5] },
  { bass: N.B2, arp: [N.B3, N.D4, N.Fs4, N.B4] },
  { bass: N.G2, arp: [N.G3, N.B3, N.D4, N.G4] },
  { bass: N.A2, arp: [N.A3, N.Cs4, N.E4, N.A4] },
  { bass: N.D3, arp: [N.D4, N.Fs4, N.A4, N.D5] },
  { bass: N.D3, arp: [N.D4, N.A4, N.Fs4, N.D4] }
];

// B 段副歌长笛长音和声（每小节首拍悠扬进入）
const FLUTE_16 = [
  0, 0, 0, 0, 0, 0, 0, 0,
  N.G5, N.A5, N.Fs5, N.D5, N.G5, N.E5, N.Fs5, N.D5
];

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

let webCtx = null;
let webMasterBus = null;
let webReverbSend = null;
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
      // 主总线 + 温暖空间延迟混响（彻底告别干巴巴电子音）
      webMasterBus = webCtx.createGain();
      webMasterBus.gain.value = 0.85;
      webMasterBus.connect(webCtx.destination);

      const delay = webCtx.createDelay(0.5);
      delay.delayTime.value = 0.24;
      const fb = webCtx.createGain();
      fb.gain.value = 0.24;
      const wetFilter = webCtx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2100;
      const wetGain = webCtx.createGain();
      wetGain.gain.value = 0.28;

      webReverbSend = webCtx.createGain();
      webReverbSend.gain.value = 0.42;
      webReverbSend.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(fb);
      fb.connect(delay);
      wetFilter.connect(wetGain);
      wetGain.connect(webMasterBus);
    } catch (e) {
      return null;
    }
  }
  if (webCtx.state === 'suspended') {
    webCtx.resume().catch(() => {});
  }
  return webCtx;
}

/**
 * 鲁特琴/古筝拨弦音色（温暖低通包络滤波 + 柔和泛音）
 */
function webLutePluck(freq, dur, vol = 0.14, delay = 0, useReverb = true) {
  const ctx = getWebAudioCtx();
  if (!ctx || !freq || !webMasterBus) return;
  const t0 = ctx.currentTime + delay;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, t0);
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq * 2, t0);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.14, t0);
  g2.gain.exponentialRampToValueAtTime(0.005, t0 + dur * 0.45);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(3400, freq * 5.2), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 1.4), t0 + dur);
  filter.Q.value = 1.2;

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.007);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(gain);
  gain.connect(webMasterBus);
  if (useReverb && webReverbSend) gain.connect(webReverbSend);

  osc1.start(t0);
  osc2.start(t0);
  osc1.stop(t0 + dur + 0.03);
  osc2.stop(t0 + dur + 0.03);
}

/**
 * 悠扬长笛/竹笛副歌音色（柔缓起音 + 温暖颤音）
 */
function webFluteTone(freq, dur, vol = 0.075, delay = 0) {
  const ctx = getWebAudioCtx();
  if (!ctx || !freq || !webMasterBus) return;
  const t0 = ctx.currentTime + delay;

  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  lfo.frequency.setValueAtTime(5.2, t0);
  lfoGain.gain.setValueAtTime(freq * 0.008, t0);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2400, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.06);
  gain.gain.setValueAtTime(vol * 0.85, t0 + dur * 0.72);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(webMasterBus);
  if (webReverbSend) gain.connect(webReverbSend);

  osc.start(t0);
  lfo.start(t0);
  osc.stop(t0 + dur + 0.04);
  lfo.stop(t0 + dur + 0.04);
}

/**
 * 轻快行军木鼓与清脆沙锤节拍
 */
function webPercussion(kind, vol = 0.14) {
  const ctx = getWebAudioCtx();
  if (!ctx || !webMasterBus) return;
  const t0 = ctx.currentTime;
  if (kind === 'kick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.14);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
    osc.connect(gain);
    gain.connect(webMasterBus);
    osc.start(t0);
    osc.stop(t0 + 0.18);
  } else {
    // 柔和木鱼/小拍点
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'wood' ? 760 : 1240, t0);
    osc.frequency.exponentialRampToValueAtTime(320, t0 + 0.045);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    osc.connect(gain);
    gain.connect(webMasterBus);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }
}

function playWebBgmTick() {
  if (muted) return;
  const ctx = getWebAudioCtx();
  if (!ctx || ctx.state !== 'running') return;

  const step = webBgmStep % MELODY_64.length;
  const barIdx = Math.floor(step / 4);
  const beatInBar = step % 4;
  const chord = CHORDS_16[barIdx];

  // 1. 鲁特琴/古筝清脆主旋律
  const melFreq = MELODY_64[step];
  if (melFreq > 0) {
    const accent = beatInBar === 0 ? 1.15 : 0.92;
    webLutePluck(melFreq, 0.42, 0.115 * accent, 0, true);
  }

  // 2. 温暖竖琴分解和弦琶音
  const arpFreq = chord.arp[beatInBar];
  if (arpFreq > 0) {
    webLutePluck(arpFreq, 0.36, 0.052, 0.01, true);
  }

  // 3. 温暖低音贝斯（每小节第 1 拍与第 3 拍轻落）
  if (beatInBar === 0) {
    webLutePluck(chord.bass, 0.68, 0.09, 0, false);
  } else if (beatInBar === 2) {
    webLutePluck(chord.bass * 1.5, 0.45, 0.048, 0, false);
  }

  // 4. B 段副歌悠扬竹笛高音
  if (beatInBar === 0 && FLUTE_16[barIdx] > 0) {
    webFluteTone(FLUTE_16[barIdx], 0.88, 0.062, 0.02);
  }

  // 5. 轻快奇幻冒险小鼓点
  if (beatInBar === 0) {
    webPercussion('kick', 0.105);
  } else if (beatInBar === 2) {
    webPercussion('wood', 0.042);
  } else if (beatInBar === 3 && barIdx % 2 === 1) {
    webPercussion('tap', 0.026);
  }

  webBgmStep += 1;
}

function ensureWebBgmLoop() {
  if (webBgmTimer) return;
  playWebBgmTick();
  // 124 BPM 八分音符 ≈ 242ms，轻快欢脱有呼吸感
  webBgmTimer = setInterval(playWebBgmTick, 242);
}

function startBgm() {
  bgmWanted = true;
  if (muted) return;

  if (isWeChatAudio()) {
    if (!wxBgmCtx) {
      wxBgmCtx = wx.createInnerAudioContext();
      wxBgmCtx.src = '/assets/audio/bgm.wav';
      wxBgmCtx.loop = true;
      wxBgmCtx.volume = 0.42;
      if (wx.setInnerAudioOption) {
        try { wx.setInnerAudioOption({ obeyMuteSwitch: false }); } catch (e) {}
      }
    }
    try { wxBgmCtx.play(); } catch (e) {}
    return;
  }

  const ctx = getWebAudioCtx();
  if (!ctx) return;
  if (ctx.state === 'running') {
    ensureWebBgmLoop();
  } else {
    ctx.resume().then(() => {
      if (!muted && bgmWanted) ensureWebBgmLoop();
    }).catch(() => {});
  }
}

function unlockWebAudio() {
  if (isWeChatAudio()) return true;
  const ctx = getWebAudioCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      if (!muted && bgmWanted) startBgm();
    }).catch(() => {});
    return false;
  }
  startBgm();
  return true;
}

function stopBgm(clearIntent = true) {
  if (clearIntent) bgmWanted = false;
  if (wxBgmCtx) {
    try { wxBgmCtx.pause(); } catch (e) {}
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
    let pool = wxSfxPool[name];
    if (!pool) {
      pool = [];
      wxSfxPool[name] = pool;
    }
    let inst = pool.find((item) => item.paused);
    if (!inst && pool.length < 4) {
      inst = wx.createInnerAudioContext();
      inst.src = src;
      inst.volume = name === 'peg_hit' ? 0.34 : 0.65;
      pool.push(inst);
    }
    if (!inst) inst = pool[0];
    try {
      inst.stop();
      inst.play();
    } catch (e) {}
    return;
  }

  const ctx = getWebAudioCtx();
  if (!ctx) return;
  if (bgmWanted && !webBgmTimer) startBgm();

  if (name === 'peg_hit') {
    const row = (opts && typeof opts.row === 'number') ? opts.row : 0;
    const freq = MARIMBA_SCALE[row % MARIMBA_SCALE.length];
    webLutePluck(freq, 0.16, 0.13, 0, true);
  } else if (name === 'place') {
    webLutePluck(659.25, 0.11, 0.14, 0, false);
    webLutePluck(880.0, 0.15, 0.12, 0.04, true);
  } else if (name === 'special_hit') {
    webLutePluck(739.99, 0.18, 0.16, 0, true);
    webLutePluck(1174.66, 0.24, 0.14, 0.05, true);
  } else if (name === 'cup_normal') {
    webLutePluck(587.33, 0.22, 0.16, 0, true);
    webLutePluck(880.0, 0.28, 0.14, 0.06, true);
  } else if (name === 'cup_jackpot') {
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, idx) => {
      webLutePluck(f, 0.36, 0.17, idx * 0.048, true);
    });
  } else if (name === 'charge') {
    webPercussion('kick', 0.26);
    webLutePluck(587.33, 0.22, 0.15, 0.04, true);
    webLutePluck(880.0, 0.32, 0.16, 0.11, true);
  } else if (name === 'skill') {
    webPercussion('kick', 0.3);
    [587.33, 880.0, 1174.66, 1479.98].forEach((f, idx) => {
      webLutePluck(f, 0.42, 0.18, idx * 0.045, true);
    });
    webFluteTone(1174.66, 0.45, 0.11, 0.08);
  } else if (name === 'victory') {
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, idx) => {
      webLutePluck(f, 0.48, 0.18, idx * 0.08, true);
    });
    webFluteTone(1174.66, 0.65, 0.12, 0.28);
  } else if (name === 'defeat') {
    [493.88, 440.0, 369.99, 293.66].forEach((f, idx) => {
      webLutePluck(f, 0.42, 0.15, idx * 0.12, true);
    });
  }
}

function isMuted() {
  return muted;
}

function setMuted(val) {
  muted = Boolean(val);
  if (typeof wx !== 'undefined' && wx.setStorageSync) {
    try { wx.setStorageSync(MUTE_KEY, muted); } catch (e) {}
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

module.exports = {
  startBgm,
  stopBgm,
  unlockWebAudio,
  playSfx,
  isMuted,
  setMuted,
  toggleMute
};
