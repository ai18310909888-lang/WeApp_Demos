/**
 * 聚灵弹阵 - 云海赤金仙宫 · 全横版 2.5D 修仙演武场渲染器（纯 Canvas 2D，跨端一致）
 * 100% 满幅呈现云海仙宫问道台、2.5D 高清修仙兵团、天降赤金流光柱与三连八卦法阵
 */

const { formatCupMult } = require('./physics');
const { ARENA_W, ARENA_H, GROUND_TOP, GROUND_BOTTOM } = require('./battle');
const spriteStore = require('./sprites');

function resolveSpriteId(u) {
  const id = u.id;
  if (id === 'captain') return 'elixir';
  if (id === 'sword' || id === 'archer' || id === 'golem' || id === 'thunder' || id === 'elixir') return id;
  if (id === 'wolf' || id === 'boss_wolf_chief') return 'wolf';
  if (id === 'fox' || id === 'spider' || id === 'boss_venom_queen') return 'fox';
  if (id === 'rock' || id === 'flame_guard' || id === 'boss_rock_lord' || id === 'boss_bear') return 'boss_bear';
  if (id === 'ice_golem' || id === 'boss_frost') return 'boss_frost';
  if (id === 'wraith' || id === 'demon_mage' || id === 'boss_abyss') return 'boss_abyss';
  return u.side === 'ally' ? 'sword' : 'wolf';
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * 100% 横屏全屏无黑边视口计算：
 * - 背景高清云海仙宫 Cover 铺满整块画布（0px 黑边）
 * - 战斗区水平铺满全屏安全宽度、垂直落在顶栏(40px)与底栏(70px)之间，角色 1:1 等比不拉伸！
 */
function computeLayout(canvasW, canvasH) {
  const isWide = canvasW / Math.max(1, canvasH) >= 1.1;
  const topSafe = isWide ? 42 : 48;
  const bottomSafe = isWide ? 72 : 80;
  const sidePad = isWide ? 10 : 6;

  const usableW = Math.max(200, canvasW - sidePad * 2);
  const usableH = Math.max(150, canvasH - topSafe - bottomSafe);
  const scaleY = usableH / ARENA_H;
  const scaleX = usableW / ARENA_W;
  // 角色与特效保持清晰 1:1 比例（取高度与宽度综合稳健值，既放大威武又不变形）
  const unitScale = Math.min(scaleX, scaleY * 1.18);

  const arenaRect = {
    x: sidePad,
    y: topSafe,
    w: usableW,
    h: usableH,
    scale: unitScale,
    scaleX,
    scaleY
  };
  return { isWide, arenaRect };
}

class GameRenderer {
  constructor() {
    this.time = 0;
    this.motes = [];
    for (let i = 0; i < 28; i++) {
      this.motes.push({
        x: (i * 0.371) % 1,
        y: (i * 0.619) % 1,
        r: 1.2 + (i % 4) * 0.75,
        spd: 0.016 + (i % 5) * 0.006,
        phase: i * 1.3,
        color: i % 4 === 0 ? '#9ae6d4' : '#fef08a'
      });
    }
  }

  render(ctx, canvasWidth, canvasHeight, state) {
    if (!ctx || !canvasWidth || !canvasHeight) return;
    this.time += 1 / 60;

    const layout = computeLayout(canvasWidth, canvasHeight);
    const ar = layout.arenaRect;

    ctx.save();
    let shakeX = 0;
    let shakeY = 0;
    if (state.battle && state.battle.screenShake > 0) {
      const mag = state.battle.screenShake * 10;
      shakeX = Math.sin(this.time * 95) * mag;
      shakeY = Math.cos(this.time * 80) * mag * 0.7;
    }

    // 1. 全屏 Cover 铺满高清手绘「云海赤金仙宫问道台」（边缘到边缘 0 黑边！）
    ctx.save();
    ctx.translate(shakeX, shakeY);
    this._drawFullScreenPalaceBg(ctx, canvasWidth, canvasHeight);
    ctx.restore();

    // 2. 战斗实体与电影级特效层（水平铺满全屏、角色保持 1:1 等比清晰！）
    ctx.save();
    ctx.translate(ar.x + shakeX, ar.y + shakeY);
    this._drawArenaEntities(ctx, ar, state);
    ctx.restore();

    // 3. 顶部纤细鎏金战况 HUD（紧贴悬浮顶栏下方，干净不遮挡仙宫与角色）
    this._drawFullScreenHUD(ctx, canvasWidth, canvasHeight, ar, state);

    ctx.restore();
  }

  _drawFullScreenPalaceBg(ctx, cw, ch) {
    const bgImg = spriteStore.getUiAsset('arena_bg');
    if (bgImg && bgImg.width > 0) {
      const imgRatio = bgImg.width / bgImg.height;
      const viewRatio = cw / Math.max(1, ch);
      let dw, dh, dx, dy;
      if (viewRatio > imgRatio) {
        dw = cw + 12;
        dh = dw / imgRatio;
        dx = -6;
        // 横屏超宽时优先对齐中下部汉白玉广场与云海仙宫腰线
        dy = (ch - dh) * 0.54;
      } else {
        dh = ch + 12;
        dw = dh * imgRatio;
        dx = (cw - dw) / 2;
        dy = -6;
      }
      ctx.drawImage(bgImg, dx, dy, dw, dh);
    } else {
      // 兜底渐变（图片加载瞬间不闪烁）
      const sky = ctx.createLinearGradient(0, 0, 0, ch);
      sky.addColorStop(0, '#1e1129');
      sky.addColorStop(0.45, '#6a3c32');
      sky.addColorStop(1, '#7a7068');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, cw + 20, ch + 20);
    }

    // 动态天际暖金圣光束（lighter 柔光随时间微微呼吸扫动）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rayShift = Math.sin(this.time * 0.55) * 28;
    const rayGrad = ctx.createLinearGradient(cw * 0.48 + rayShift, 0, cw * 0.52 - rayShift, ch * 0.72);
    rayGrad.addColorStop(0, 'rgba(255, 232, 160, 0.16)');
    rayGrad.addColorStop(0.55, 'rgba(255, 200, 110, 0.06)');
    rayGrad.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(cw * 0.34 + rayShift, 0);
    ctx.lineTo(cw * 0.66 + rayShift, 0);
    ctx.lineTo(cw * 0.78 - rayShift, ch * 0.75);
    ctx.lineTo(cw * 0.22 - rayShift, ch * 0.75);
    ctx.closePath();
    ctx.fill();

    // 中央汉白玉八卦阵呼吸鎏金微光
    const baguaPulse = 0.08 + Math.sin(this.time * 2.1) * 0.04;
    const bgR = Math.min(cw * 0.22, ch * 0.30);
    const baguaG = ctx.createRadialGradient(cw * 0.5, ch * 0.68, 4, cw * 0.5, ch * 0.68, bgR);
    baguaG.addColorStop(0, `rgba(254, 240, 138, ${baguaPulse * 1.4})`);
    baguaG.addColorStop(0.6, `rgba(246, 173, 85, ${baguaPulse * 0.6})`);
    baguaG.addColorStop(1, 'rgba(246, 173, 85, 0)');
    ctx.fillStyle = baguaG;
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, ch * 0.68, bgR, bgR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 左侧山门赤金灵力结界微光幕
    const gateGrad = ctx.createLinearGradient(0, ch * 0.4, cw * 0.10, ch * 0.4);
    gateGrad.addColorStop(0, 'rgba(254, 226, 146, 0.24)');
    gateGrad.addColorStop(1, 'rgba(254, 226, 146, 0)');
    ctx.fillStyle = gateGrad;
    ctx.fillRect(0, ch * 0.38, cw * 0.10, ch * 0.62);

    // 28 颗全场缓慢上升的仙气灵尘光粒（让整个仙宫鲜活流动！）
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const py = ((m.y - this.time * m.spd) % 1 + 1) % 1;
      const px = m.x + Math.sin(this.time * 0.9 + m.phase) * 0.018;
      const tw = 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(this.time * 2.6 + m.phase));
      ctx.globalAlpha = tw;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(px * cw, py * ch, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 顶部/底部极柔和电影暗角，让悬浮顶栏与底部起卦台文字清晰通透
    const topVignette = ctx.createLinearGradient(0, 0, 0, 72);
    topVignette.addColorStop(0, 'rgba(14, 7, 18, 0.58)');
    topVignette.addColorStop(1, 'rgba(14, 7, 18, 0)');
    ctx.fillStyle = topVignette;
    ctx.fillRect(0, 0, cw, 72);

    const botVignette = ctx.createLinearGradient(0, ch - 96, 0, ch);
    botVignette.addColorStop(0, 'rgba(14, 7, 18, 0)');
    botVignette.addColorStop(1, 'rgba(14, 7, 18, 0.68)');
    ctx.fillStyle = botVignette;
    ctx.fillRect(0, ch - 96, cw, 96);
  }

  // =====================================================================
  // 一、全屏自适应战场实体与电影级高光特效
  // =====================================================================
  _drawArenaEntities(ctx, ar, state) {
    const { battle } = state;
    // 将逻辑演武场 (640×340) 的实体坐标映射到全屏宽幅汉白玉广场（角色保持 1:1 比例不压扁！）
    // 地面逻辑区间 GROUND_TOP..GROUND_BOTTOM (72..304) 精准落在 ar.h 的 53%..95%（完全位于汉白玉围栏内侧广场！）
    const sx = ar.w / ARENA_W;
    const uScale = Math.max(0.85, Math.min(1.55, ar.scale));

    ctx.save();
    const groundSpan = (0.42 * ar.h) / Math.max(1, GROUND_BOTTOM - GROUND_TOP);
    const originY = 0.53 * ar.h - GROUND_TOP * groundSpan;
    ctx.translate(0, originY);
    ctx.scale(sx, groundSpan);
    // 计算角色与特效反拉伸补偿比，确保 2.5D 高清角色 100% 不变形！
    this._charAspectCompX = groundSpan / Math.max(0.01, sx);
    this._charBoostScale = Math.max(0.95, Math.min(2.05, uScale / Math.max(0.01, groundSpan)));

    // Boss 地面预警红圈（底层）
    if (battle.bossWarning) {
      const w = battle.bossWarning;
      const ratio = 1 - w.timer / w.maxTimer;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 6, w.radius, w.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(229, 62, 62, ${0.22 + ratio * 0.34})`;
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#fc8181';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 6, w.radius * ratio, w.radius * 0.52 * ratio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff5f5';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.translate(w.x, w.y - w.radius * 0.52 - 8);
      ctx.scale(this._charAspectCompX, 1);
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#1a0a08';
      ctx.lineWidth = 3.2;
      ctx.font = 'bold 13px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.strokeText(`⚡ ${w.name} · 点圈御风闪避！`, 0, 0);
      ctx.fillText(`⚡ ${w.name} · 点圈御风闪避！`, 0, 0);
      ctx.restore();
    }

    // 落地圆烟尘
    this._drawDustPuffs(ctx, battle.dustPuffs);

    // 地面冲击波、青莲法阵、穿透剑气与闪电链
    this._drawArenaEffects(ctx, battle.effects);

    // 天降赤金通天光柱
    if (battle.skyBeams && battle.skyBeams.length > 0) {
      this._drawSkyBeams(ctx, battle.skyBeams);
    }

    // 疾风突刺运动残影
    this._drawAfterimages(ctx, battle.afterimages || []);

    // 全部单位 + 阵亡残影按 Y 轴景深排序
    const renderList = battle.allyUnits
      .concat(battle.enemyUnits)
      .concat(battle.dyingUnits.map((d) => ({ ...d, _dying: true })))
      .sort((a, b) => a.y - b.y);

    for (let i = 0; i < renderList.length; i++) {
      this._drawCharacter(ctx, renderList[i]);
    }

    // 近战高光弧形剑气 / 妖爪 / 重锤
    this._drawSlashArcs(ctx, battle.slashArcs);

    // 抛物线高光弹道
    this._drawProjectiles(ctx, battle.projectiles);

    // 命中高光星芒火花
    this._drawHitSparks(ctx, battle.hitSparks || []);

    // 伤害与绝技飘字（反校正保持字体端正不拉伸）
    this._drawDamageTexts(ctx, battle.damageTexts);

    ctx.restore();

    // 天命三连 / 阴阳合璧全屏仙宫播报（直接按屏幕像素比例居中绘制，清晰大气）
    if (battle.divinationBanner) {
      this._drawDivinationBanner(ctx, ar, battle.divinationBanner);
    }
  }

  _drawSkyBeams(ctx, beams) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      const alpha = Math.max(0, bm.life / bm.maxLife);
      const w = (bm.isTriple ? 44 : 26) * (0.48 + alpha * 0.52) * compX * boost;

      // 宽幅柔和外晕通天光柱
      const outerGrad = ctx.createLinearGradient(bm.x, -260, bm.x, bm.y + 18);
      outerGrad.addColorStop(0, 'rgba(255, 245, 200, 0)');
      outerGrad.addColorStop(0.4, bm.color || '#fbd38d');
      outerGrad.addColorStop(1, '#fffbeb');
      ctx.globalAlpha = alpha * 0.42;
      ctx.fillStyle = outerGrad;
      ctx.fillRect(bm.x - w * 0.9, -260, w * 1.8, bm.y + 278);

      // 主干暖金通天光幕
      ctx.globalAlpha = alpha * 0.78;
      ctx.fillStyle = outerGrad;
      ctx.fillRect(bm.x - w * 0.48, -240, w * 0.96, bm.y + 254);

      // 内芯炽白圣光柱
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bm.x - w * 0.16, -220, w * 0.32, bm.y + 230);

      // 落地双层发光鎏金仙阵圈（1:1 比例椭圆）
      const ringRx = w * 1.65;
      const ringRy = ringRx * 0.36 / Math.max(0.25, compX);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = (bm.isTriple ? 3.2 : 2.2) * boost;
      ctx.beginPath();
      ctx.ellipse(bm.x, bm.y + 6, ringRx, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * boost;
      ctx.beginPath();
      ctx.ellipse(bm.x, bm.y + 6, ringRx * 0.58, ringRy * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 落点十字星芒耀斑
      ctx.save();
      ctx.translate(bm.x, bm.y + 4);
      ctx.scale(compX * boost, boost);
      const flare = (bm.isTriple ? 28 : 18) * alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -flare * 0.9); ctx.lineTo(flare * 0.16, -flare * 0.16);
      ctx.lineTo(flare * 1.2, 0); ctx.lineTo(flare * 0.16, flare * 0.16);
      ctx.lineTo(0, flare * 0.9); ctx.lineTo(-flare * 0.16, flare * 0.16);
      ctx.lineTo(-flare * 1.2, 0); ctx.lineTo(-flare * 0.16, -flare * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawDivinationBanner(ctx, ar, banner) {
    const alpha = Math.min(1, (banner.life / banner.maxLife) * 2.2);
    const scale = 0.94 + (1 - Math.min(1, banner.life / banner.maxLife)) * 0.08;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ar.w / 2, ar.h * 0.30);
    ctx.scale(scale, scale);

    if (banner.isTriple) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.rotate(this.time * 1.5);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const bw = banner.isTriple ? 380 : 280;
    const bh = 48;
    const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    bg.addColorStop(0, 'rgba(38, 14, 22, 0)');
    bg.addColorStop(0.18, 'rgba(54, 20, 26, 0.88)');
    bg.addColorStop(0.5, 'rgba(104, 42, 26, 0.94)');
    bg.addColorStop(0.82, 'rgba(54, 20, 26, 0.88)');
    bg.addColorStop(1, 'rgba(38, 14, 22, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

    ctx.strokeStyle = 'rgba(254, 232, 160, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.38, -bh / 2);
    ctx.lineTo(bw * 0.38, -bh / 2);
    ctx.moveTo(-bw * 0.38, bh / 2);
    ctx.lineTo(bw * 0.38, bh / 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = banner.isTriple ? '900 19px "Songti SC", "STSong", serif' : '900 15px "Songti SC", "STSong", serif';
    ctx.strokeStyle = '#240a06';
    ctx.lineWidth = 3.6;
    ctx.strokeText(banner.title, 0, 0);
    ctx.fillStyle = banner.color || '#fef08a';
    ctx.fillText(banner.title, 0, 0);

    ctx.font = 'bold 11.5px sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(banner.sub, 0, 17);
    ctx.restore();
  }

  _drawFullScreenHUD(ctx, cw, ch, ar, state) {
    const { battle, phase, timeLeft, hazard } = state;
    const stats = battle.getArmyHpStats();

    const barY = ar.y + 8;
    const barW = Math.min(185, Math.max(125, cw * 0.21));
    const barH = 14;
    const leftX = ar.x + 6;
    const rightX = ar.x + ar.w - barW - 6;

    // 左侧：我方碧玉鎏金血条 + 护阵血量
    roundRectPath(ctx, leftX, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(20, 10, 22, 0.72)';
    ctx.fill();
    roundRectPath(ctx, leftX + 1.5, barY + 1.5, Math.max(0, (barW - 3) * (stats.allyPct / 100)), barH - 3, 5.5);
    const allyGrad = ctx.createLinearGradient(leftX, barY, leftX + barW, barY);
    allyGrad.addColorStop(0, '#2c7a7b');
    allyGrad.addColorStop(1, '#68d391');
    ctx.fillStyle = allyGrad;
    ctx.fill();
    roundRectPath(ctx, leftX, barY, barW, barH, 7);
    ctx.strokeStyle = 'rgba(254, 226, 146, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fffaf0';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`仙门 ${stats.allyPct}%`, leftX + 7, barY + 10.5);

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = 'rgba(18, 8, 12, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeText(`护阵 ${Math.max(0, Math.round(battle.baseHp))}`, leftX + 2, barY + 27);
    ctx.fillText(`护阵 ${Math.max(0, Math.round(battle.baseHp))}`, leftX + 2, barY + 27);

    // 右侧：敌方丹砂血条 + 天象标签
    roundRectPath(ctx, rightX, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(20, 10, 22, 0.72)';
    ctx.fill();
    const eFillW = Math.max(0, (barW - 3) * (stats.enemyPct / 100));
    roundRectPath(ctx, rightX + barW - 1.5 - eFillW, barY + 1.5, eFillW, barH - 3, 5.5);
    const eneGrad = ctx.createLinearGradient(rightX, barY, rightX + barW, barY);
    eneGrad.addColorStop(0, '#fc8181');
    eneGrad.addColorStop(1, '#c53030');
    ctx.fillStyle = eneGrad;
    ctx.fill();
    roundRectPath(ctx, rightX, barY, barW, barH, 7);
    ctx.strokeStyle = 'rgba(254, 226, 146, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fff5f5';
    ctx.textAlign = 'right';
    ctx.fillText(`妖军 ${stats.enemyPct}%`, rightX + barW - 7, barY + 10.5);

    if (hazard && hazard.label) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeText(`✦ ${hazard.label}`, rightX + barW - 2, barY + 27);
      ctx.fillText(`✦ ${hazard.label}`, rightX + barW - 2, barY + 27);
    }

    // 正中：倒计时 / 提示 + 妖王大血条
    const cx = cw / 2;
    const sec = Math.max(0, timeLeft || 0);
    const minStr = Math.floor(sec / 60);
    const secStr = String(sec % 60).padStart(2, '0');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = 'rgba(22, 9, 14, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.font = 'bold 14px "Songti SC", "STSong", serif';
    const timeText = phase === 'PREPARE' ? '✦ 点下方起卦召兵 ✦' : `${minStr}:${secStr}`;
    ctx.strokeText(timeText, cx, barY + 12);
    ctx.fillText(timeText, cx, barY + 12);

    if (stats.boss) {
      const bw = Math.min(260, cw * 0.30);
      const bh = 11;
      const bx = cx - bw / 2;
      const by = barY + 18;
      roundRectPath(ctx, bx, by, bw, bh, 5.5);
      ctx.fillStyle = 'rgba(24, 10, 16, 0.82)';
      ctx.fill();
      roundRectPath(ctx, bx + 1.5, by + 1.5, Math.max(0, (bw - 3) * (stats.boss.pct / 100)), bh - 3, 4);
      ctx.fillStyle = stats.boss.enraged ? '#b794f4' : '#e53e3e';
      ctx.fill();
      roundRectPath(ctx, bx, by, bw, bh, 5.5);
      ctx.strokeStyle = 'rgba(254, 226, 146, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx - 1, by + bh / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = stats.boss.enraged ? '#e9d8fd' : '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#9b2c2c';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = stats.boss.enraged ? '#e9d8fd' : '#fef08a';
      ctx.strokeStyle = 'rgba(20, 8, 12, 0.9)';
      ctx.lineWidth = 2.8;
      ctx.font = 'bold 11px "Songti SC", "STSong", serif';
      const label = `${stats.boss.name}${stats.boss.enraged ? ' [狂暴]' : ''} · ${stats.boss.pct}%`;
      ctx.strokeText(label, cx, by + bh + 13);
      ctx.fillText(label, cx, by + bh + 13);
    }
  }

  // =====================================================================
  // 二、强差异化粗描边卡通骨骼角色（含走路、挥劈、拉弓、抛石、受击翻滚）
  // =====================================================================
  _drawCharacter(ctx, u) {
    const isDying = Boolean(u._dying);
    const alpha = isDying ? Math.max(0, u.life / u.maxLife) : 1;
    const facing = u.side === 'ally' ? 1 : -1;
    const scale = u.scale || 1.0;
    const zHeight = isDying ? (u.z || 0) : (u.knockbackZ || 0);
    const lungeX = facing * (u.lungeOffset || 0);
    const isWalking = u.animState === 'walk' && !isDying;
    const bob = isWalking ? Math.abs(Math.sin(u.walkPhase)) * 4.5 : Math.sin(this.time * 3.8 + u.uid) * 1.1;
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;

    const spriteId = resolveSpriteId(u);
    const spriteImg = spriteStore.getSprite(spriteId);

    if (spriteImg) {
      const baseSize = u.isBoss ? 64 : 58;
      const drawSize = Math.round(baseSize * Math.min(1.9, scale));
      const footY = u.y + 10;
      const totalZ = (zHeight + (u.lungeY || 0)) / Math.max(0.5, boost);
      const shScale = Math.max(0.4, 1 - (zHeight + (u.lungeY || 0)) / 130);

      // 统一进入 1:1 屏幕等比局部坐标系（原点为角色脚底），杜绝任何宽屏拉伸！
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(u.x + lungeX, footY);
      ctx.scale(compX * boost, boost);

      // 1. 落地柔和椭圆阴影（随扑击小腾空与击飞高度实时缩放）
      ctx.beginPath();
      ctx.ellipse(0, 0, drawSize * 0.31 * shScale, drawSize * 0.10 * shScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(14, 9, 12, ${0.46 * shScale})`;
      ctx.fill();

      // 2. 护法长老青光环 / 金冠巨擘金环 / Boss 专属旋转光阵 / 满怒鎏金灵气光晕
      const rageFull = !isDying && u.side === 'ally' && u.skillType && u.maxRage > 0 && (u.rage || 0) >= u.maxRage * 0.92;
      if (!isDying && (u.isCaptain || u.tier >= 3 || u.isBoss || rageFull)) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ringColor = u.isBoss
          ? (u.enraged ? '#d6bcfa' : '#fc8181')
          : (u.isCaptain ? '#5eead4' : '#fef08a');
        // 脚底柔光扩散晕
        const auraR = drawSize * (u.isBoss ? 0.56 : 0.44);
        const ag = ctx.createRadialGradient(0, 0, 2, 0, 0, auraR);
        ag.addColorStop(0, u.isBoss ? 'rgba(252, 129, 129, 0.36)' : 'rgba(254, 240, 138, 0.32)');
        ag.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.ellipse(0, 0, auraR, auraR * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = ringColor;
        ctx.lineWidth = u.isBoss ? 2.6 : 1.9;
        ctx.beginPath();
        ctx.ellipse(0, 0, drawSize * 0.39, drawSize * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (u.isBoss || u.isCaptain || u.tier >= 3) {
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -this.time * 32;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, drawSize * 0.47, drawSize * 0.16, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // 3. 2.5D 高清角色自然踏步疾走 + 蓄力/突刺 + 受击弹性挤压
      let atkTilt = 0;
      const walkStep = isWalking ? Math.abs(Math.sin(u.walkPhase)) : 0;
      let stretchY = isWalking
        ? 0.985 + walkStep * 0.035
        : 1 + Math.sin(this.time * 3.6 + u.uid) * 0.022;

      if (u.attackAnim > 0) {
        if (u.attackAnim < 0.34) {
          const t = u.attackAnim / 0.34;
          atkTilt = -0.20 * facing * t;
          stretchY = 1 - 0.12 * t;
        } else if (u.attackAnim < 0.64) {
          const t = (u.attackAnim - 0.34) / 0.30;
          const burst = Math.sin(t * Math.PI);
          atkTilt = (u.range >= 90 ? -0.12 : 0.28) * facing * burst;
          stretchY = 1 + 0.12 * burst;
        }
      }

      let hitTilt = 0;
      if (u.hitSquash > 0.02 && !isDying) {
        const sq = u.hitSquash;
        stretchY *= (1 - 0.18 * sq);
        hitTilt = -0.18 * facing * sq;
      }

      const squashX = 1 / Math.max(0.8, stretchY);
      const runTilt = isWalking ? (0.07 * facing + Math.sin(u.walkPhase) * 0.055) : 0;
      const runHop = isWalking ? walkStep * 1.8 : bob * 0.6;

      ctx.save();
      ctx.translate(0, -totalZ - runHop);
      if (u.tumbleAngle) {
        ctx.rotate(u.tumbleAngle);
      } else {
        ctx.rotate(runTilt + atkTilt + hitTilt);
      }
      ctx.scale(squashX, stretchY);

      ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 4, drawSize, drawSize);

      // 蓄力起手聚气光珠 + 十字星芒（电影级蓄力质感）
      if (u.attackAnim > 0.04 && u.attackAnim < 0.35 && !isDying) {
        const charge = u.attackAnim / 0.35;
        const glowR = (4.5 + charge * 8.5) * (u.isBoss ? 1.35 : 1);
        const gx = facing * drawSize * 0.26;
        const gy = -drawSize * 0.54;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(gx, gy, 1, gx, gy, glowR * 1.9);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.4, u.side === 'ally' ? '#5eead4' : '#fc8181');
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(gx, gy, glowR * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // 十字耀斑
        ctx.fillStyle = '#ffffff';
        ctx.translate(gx, gy);
        ctx.rotate(charge * 1.2);
        ctx.beginPath();
        ctx.moveTo(0, -glowR * 1.25); ctx.lineTo(glowR * 0.18, -glowR * 0.18);
        ctx.lineTo(glowR * 1.25, 0); ctx.lineTo(glowR * 0.18, glowR * 0.18);
        ctx.lineTo(0, glowR * 1.25); ctx.lineTo(-glowR * 0.18, glowR * 0.18);
        ctx.lineTo(-glowR * 1.25, 0); ctx.lineTo(-glowR * 0.18, -glowR * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 受击轮廓高光（只提亮角色本体不透明像素，绝对不出现白方块！）
      if (u.hitFlash > 0.22 && !isDying) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.75, u.hitFlash * 0.82);
        ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
        ctx.restore();
      }

      // 受击发光八角撞击星芒
      if (u.hitFlash > 0.35 && !isDying) {
        const sparkR = 8 + u.hitFlash * 7;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(facing * 4, -drawSize * 0.52);
        ctx.rotate(u.hitFlash * 2.6);
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? sparkR : sparkR * 0.30;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // 3.5 金盾护体光环 / 青莲加速风环 / 眩晕星环（均在 1:1 局部坐标系内）
      if (!isDying && u.shield > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
        ctx.fillStyle = 'rgba(246, 224, 94, 0.16)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, -totalZ - drawSize * 0.44, drawSize * 0.36, drawSize * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (!isDying && u.hasteTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(104, 211, 145, 0.92)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(0, 3, drawSize * 0.35, drawSize * 0.12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (!isDying && u.stunTimer > 0) {
        ctx.save();
        const sy = -totalZ - drawSize - 2;
        ctx.fillStyle = '#fef08a';
        for (let s = 0; s < 3; s++) {
          const ang = this.time * 7 + (s * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * 11, sy + Math.sin(ang) * 3.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. 血条（含金色护盾叠加）+ 我方兵种专属金色怒气条
      const showHp = !isDying && !u.isBoss && (u.hp < u.maxHp || u.shield > 0);
      const showRage = !isDying && u.side === 'ally' && u.skillType && u.maxRage > 0;
      if (showHp || showRage) {
        const bw = Math.round(drawSize * 0.56);
        const bx = -bw / 2;
        const by = -totalZ - drawSize - 4;
        if (showHp) {
          ctx.fillStyle = 'rgba(16, 10, 12, 0.88)';
          ctx.fillRect(bx - 1, by - 1, bw + 2, 5.5);
          ctx.fillStyle = u.side === 'ally' ? '#48bb78' : '#f56565';
          ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 3.5);
          if (u.shield > 0) {
            const shW = Math.min(bw, bw * (u.shield / u.maxHp));
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(bx, by, shW, 2.0);
          }
        }
        if (showRage) {
          const ry = showHp ? by + 5 : by + 1;
          const ragePct = Math.max(0, Math.min(1, (u.rage || 0) / u.maxRage));
          ctx.fillStyle = 'rgba(16, 10, 12, 0.85)';
          ctx.fillRect(bx - 1, ry - 0.5, bw + 2, 3.2);
          ctx.fillStyle = ragePct >= 1 ? (Math.sin(this.time * 16) > 0 ? '#ffffff' : '#fef08a') : '#f6ad55';
          ctx.fillRect(bx, ry, bw * ragePct, 2.2);
        }
      }

      // 5. 金冠巨擘头顶金冠标志 / 护法长老称号标
      if (!isDying && u.side === 'ally' && (u.tier >= 3 || u.isCaptain)) {
        const cy = -totalZ - drawSize - 10;
        ctx.save();
        if (u.tier >= 3) {
          ctx.fillStyle = '#fef08a';
          ctx.strokeStyle = '#1c1008';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-8, cy + 4);
          ctx.lineTo(-9, cy - 4);
          ctx.lineTo(-3.5, cy + 0.5);
          ctx.lineTo(0, cy - 6);
          ctx.lineTo(3.5, cy + 0.5);
          ctx.lineTo(9, cy - 4);
          ctx.lineTo(8, cy + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (u.isCaptain) {
          ctx.fillStyle = '#9ae6d4';
          ctx.strokeStyle = '#0a1816';
          ctx.lineWidth = 2.6;
          ctx.font = 'bold 10.5px "Songti SC", "STSong", serif';
          ctx.textAlign = 'center';
          ctx.strokeText('✦ 护法', 0, cy + 2);
          ctx.fillText('✦ 护法', 0, cy + 2);
        }
        ctx.restore();
      }

      ctx.restore();
      return;
    }

    // 兜底：精灵图尚未加载完成前的轻量矢量渲染（同样应用 1:1 比例反校正）
    ctx.save();
    ctx.globalAlpha = alpha;
    const shScale = Math.max(0.45, 1 - zHeight / 130);
    ctx.translate(u.x + lungeX, u.y + 8);
    ctx.scale(compX * boost, boost);
    ctx.beginPath();
    ctx.ellipse(0, 0, (14 * scale) * shScale, (5.5 * scale) * shScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(15, 13, 12, ${0.34 * shScale})`;
    ctx.fill();

    ctx.translate(0, -8 - zHeight / Math.max(0.5, boost) - bob);
    if (u.tumbleAngle) ctx.rotate(u.tumbleAngle);
    ctx.scale(facing * scale, scale);
    const legSwing = isWalking ? Math.sin(u.walkPhase) * 7 : 0;
    this._drawHumanoidUnit(ctx, u, 0, legSwing);
    ctx.restore();
  }

  /**
   * 机械载具：破阵灵弩抛雷车（对标参考图投石车，辨识度爆棚！）
   */
  _drawCatapultUnit(ctx, u, swing) {
    const wheelRot = u.animState === 'walk' ? u.walkPhase * 0.7 : 0;
    const armAngle = -0.55 + swing * 0.95;

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 抛雷长臂
    ctx.save();
    ctx.translate(-2, -10);
    ctx.rotate(armAngle);
    ctx.fillStyle = '#9c6633';
    ctx.strokeStyle = '#1a110b';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, -20, -3.5, 24, 7, 2);
    ctx.fill();
    ctx.stroke();
    // 末端勺斗 + 发光紫霄雷球
    ctx.beginPath();
    ctx.arc(-20, -1, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#6b4226';
    ctx.fill();
    ctx.stroke();
    if (u.attackAnim < 0.5) {
      ctx.beginPath();
      ctx.arc(-20, -4, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#b794f4';
      ctx.fill();
      ctx.strokeStyle = '#2d1457';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();

    // 车架底座 + 支撑三角木框
    ctx.fillStyle = '#8b5a2b';
    ctx.strokeStyle = '#1a110b';
    ctx.lineWidth = 2.3;
    roundRectPath(ctx, -18, -10, 36, 9, 3);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(2, -24);
    ctx.lineTo(12, -10);
    ctx.strokeStyle = '#1a110b';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#b7793c';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 前后两个真实转动的木车轮
    [-11, 11].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, 1);
      ctx.rotate(wheelRot);
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#6d4423';
      ctx.fill();
      ctx.strokeStyle = '#1a110b';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // 轮辐
      ctx.beginPath();
      ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
      ctx.moveTo(0, -6); ctx.lineTo(0, 6);
      ctx.strokeStyle = '#2d1b0e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#e2c18a';
      ctx.fill();
      ctx.restore();
    });
  }

  /**
   * 粗黑描边手绘卡通人型/妖王骨骼（根据 visualType 呈现鲜明外观与武器）
   */
  _drawHumanoidUnit(ctx, u, swing, legSwing) {
    const vt = u.visualType;
    const isBoss = Boolean(u.isBoss);
    const isHeavy = vt === 'golem' || vt === 'heavy_orc' || vt === 'ice_knight' || vt === 'flame_knight' || vt === 'boss_rock' || vt === 'boss_bear';
    const isProphet = vt === 'boss_prophet' || vt === 'boss_abyss' || vt === 'boss_venom';

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#17110e';

    // 背后仙环（金丹真传 / 狂暴魔君）
    if (vt === 'elixir' || (vt === 'boss_abyss' && u.enraged)) {
      ctx.save();
      ctx.strokeStyle = vt === 'elixir' ? '#f6e05e' : '#d6bcfa';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-2, -20, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1. 双腿（参考图同款生动细腿迈步）
    ctx.strokeStyle = outline;
    ctx.lineWidth = isHeavy ? 5.2 : 4.2;
    ctx.beginPath();
    ctx.moveTo(-4, -5); ctx.lineTo(-5 - legSwing, 6);
    ctx.moveTo(4, -5); ctx.lineTo(5 + legSwing, 6);
    ctx.stroke();

    ctx.strokeStyle = isHeavy ? '#4a5568' : '#f2d0a4';
    ctx.lineWidth = isHeavy ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.moveTo(-4, -5); ctx.lineTo(-5 - legSwing, 6);
    ctx.moveTo(4, -5); ctx.lineTo(5 + legSwing, 6);
    ctx.stroke();

    // 2. 身体/衣袍（按职业明显区分胖瘦高矮与配色）
    const bodyW = isHeavy ? 18 : (isProphet ? 15 : 13);
    const bodyH = isProphet ? 22 : (isHeavy ? 18 : 15);
    const bodyY = -5 - bodyH;

    let robeColor = '#2b6cb0';
    let trimColor = '#ecc94b';
    if (vt === 'captain') { robeColor = '#2c7a7b'; trimColor = '#f6e05e'; }
    else if (vt === 'sword') { robeColor = '#2b6cb0'; trimColor = '#90cdf4'; }
    else if (vt === 'archer') { robeColor = '#3182ce'; trimColor = '#cbd5e0'; }
    else if (vt === 'golem') { robeColor = '#5a6577'; trimColor = '#e53e3e'; }
    else if (vt === 'elixir') { robeColor = '#c53030'; trimColor = '#f6e05e'; }
    else if (vt === 'axe_goblin') { robeColor = '#9b2c2c'; trimColor = '#feb2b2'; }
    else if (vt === 'enemy_archer') { robeColor = '#8c3d22'; trimColor = '#f6ad55'; }
    else if (vt === 'heavy_orc') { robeColor = '#4a5568'; trimColor = '#a0aec0'; }
    else if (vt === 'venom_mage') { robeColor = '#276749'; trimColor = '#68d391'; }
    else if (vt === 'ice_knight') { robeColor = '#2b6cb0'; trimColor = '#bee3f8'; }
    else if (vt === 'dark_mage') { robeColor = '#553c9a'; trimColor = '#d6bcfa'; }
    else if (vt === 'flame_knight') { robeColor = '#9c4221'; trimColor = '#f6ad55'; }
    else if (vt === 'flame_mage') { robeColor = '#9b2c2c'; trimColor = '#fc8181'; }
    else if (vt === 'boss_chief') { robeColor = '#9b2c2c'; trimColor = '#f6e05e'; }
    else if (vt === 'boss_rock') { robeColor = '#3b4252'; trimColor = '#d8dee9'; }
    else if (vt === 'boss_venom') { robeColor = '#22543d'; trimColor = '#9ae6b4'; }
    else if (vt === 'boss_bear') { robeColor = '#742a2a'; trimColor = '#f6ad55'; }
    else if (vt === 'boss_prophet') { robeColor = '#f7fafc'; trimColor = '#d69e2e'; }
    else if (vt === 'boss_abyss') { robeColor = '#322659'; trimColor = '#f6e05e'; }

    // 披风（Boss/长老专属飘动感）
    if (isBoss || vt === 'captain' || vt === 'elixir') {
      ctx.fillStyle = vt === 'boss_prophet' ? '#c53030' : (vt === 'captain' ? '#e53e3e' : '#551a1a');
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-bodyW / 2 + 1, bodyY + 2);
      ctx.lineTo(-bodyW / 2 - 8 - Math.sin(this.time * 7 + u.uid) * 2.5, -2);
      ctx.lineTo(-2, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 躯干袍服
    roundRectPath(ctx, -bodyW / 2, bodyY, bodyW, bodyH, isProphet ? 4 : 5);
    ctx.fillStyle = robeColor;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 腰带 / 胸甲饰带
    ctx.fillStyle = trimColor;
    ctx.fillRect(-bodyW / 2 + 1.5, -10, bodyW - 3, 3.2);
    if (isProphet) {
      ctx.fillRect(-2, bodyY + 2, 4, bodyH - 3);
    }

    // 3. 头部 + 鲜明五官与头盔/法冠/兜帽
    const headY = bodyY - 8;
    const headR = isHeavy ? 8.5 : 8;

    // 脸部底色
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fillStyle = vt === 'boss_bear' ? '#8c5332' : (vt === 'boss_abyss' ? '#cbd5e0' : '#fcd8b4');
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 差异化头饰（一眼分清谁是谁！）
    if (vt === 'golem' || vt === 'heavy_orc' || vt === 'boss_rock') {
      // 重装铁桶盔 + 鲜红长缨（参考图红缨大骑士！）
      roundRectPath(ctx, -9, headY - 9, 18, 17, 5);
      ctx.fillStyle = '#718096';
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // 铁面竖缝
      ctx.strokeStyle = '#1a202c';
      ctx.lineWidth = 1.6;
      [-3, 0, 3].forEach((sx) => {
        ctx.beginPath(); ctx.moveTo(sx, headY - 2); ctx.lineTo(sx, headY + 5); ctx.stroke();
      });
      // 红缨羽毛
      ctx.fillStyle = vt === 'boss_rock' ? '#f6ad55' : '#e53e3e';
      ctx.beginPath();
      ctx.moveTo(-2, headY - 9);
      ctx.quadraticCurveTo(-11, headY - 17, -14, headY - 6);
      ctx.quadraticCurveTo(-8, headY - 8, 2, headY - 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (vt === 'boss_prophet') {
      // 超高白金教皇尖冠（对标参考图大先知！）
      ctx.fillStyle = '#f7fafc';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-9, headY - 2);
      ctx.quadraticCurveTo(-8, headY - 22, 0, headY - 28);
      ctx.quadraticCurveTo(8, headY - 22, 9, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 金边饰条
      ctx.strokeStyle = '#d69e2e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, headY - 24); ctx.lineTo(0, headY - 4);
      ctx.stroke();
      this._drawCartoonFace(ctx, headY, true, '#2b6cb0');
    } else if (vt === 'boss_abyss') {
      // 魔王紫金弯角皇冠
      ctx.fillStyle = '#553c9a';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-9, headY - 4);
      ctx.lineTo(-14, headY - 18);
      ctx.lineTo(-5, headY - 10);
      ctx.lineTo(0, headY - 20);
      ctx.lineTo(5, headY - 10);
      ctx.lineTo(14, headY - 18);
      ctx.lineTo(9, headY - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      this._drawCartoonFace(ctx, headY, true, '#e53e3e');
    } else if (vt === 'archer') {
      // 侠客尖斗笠
      ctx.fillStyle = '#d6b47c';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-13, headY - 2);
      ctx.lineTo(0, headY - 13);
      ctx.lineTo(13, headY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      this._drawCartoonFace(ctx, headY + 1, false);
    } else if (vt === 'captain' || vt === 'elixir') {
      // 飘逸红/黑发丝 + 金道冠
      ctx.fillStyle = vt === 'captain' ? '#c53030' : '#2d3748';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-1, headY - 3, 8.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6e05e';
      ctx.fillRect(-3.5, headY - 14, 7, 5);
      ctx.strokeRect(-3.5, headY - 14, 7, 5);
      this._drawCartoonFace(ctx, headY + 1, false);
    } else if (vt === 'boss_bear') {
      // 圆熊耳 + 金头箍
      [-7, 7].forEach((ex) => {
        ctx.beginPath(); ctx.arc(ex, headY - 7, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#744225'; ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = '#f6e05e';
      ctx.fillRect(-8, headY - 6, 16, 3);
      this._drawCartoonFace(ctx, headY + 1, true, '#e53e3e');
    } else {
      // 经典兜帽/头盔（蓝剑修/红小兵/红弓手/法鬼）
      ctx.fillStyle = robeColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(0, headY - 2, headR + 1.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.stroke();
      this._drawCartoonFace(ctx, headY + 1, u.side === 'enemy');
    }

    // 4. 武器与手臂（随 swing 实时做挥砍 / 拉弓 / 施法动作！）
    ctx.save();
    ctx.translate(4, bodyY + 6);
    ctx.rotate(swing);

    if (vt === 'archer' || vt === 'enemy_archer') {
      // 拉弓动作
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(3, 0, 10, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      // 弓弦
      const pull = u.attackAnim > 0 && u.attackAnim < 0.5 ? -5 : 0;
      ctx.strokeStyle = '#edf2f7';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(5, -9.5); ctx.lineTo(3 + pull, 0); ctx.lineTo(5, 9.5);
      ctx.stroke();
      // 搭弦羽箭
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3 + pull, 0); ctx.lineTo(15 + pull, 0);
      ctx.stroke();
    } else if (isProphet || vt === 'venom_mage' || vt === 'dark_mage' || vt === 'flame_mage') {
      // 大法杖 + 发光魔珠
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 10); ctx.lineTo(8, -18);
      ctx.stroke();
      const orbColor = vt === 'boss_prophet' ? '#63b3ed' : (vt === 'boss_venom' || vt === 'venom_mage' ? '#68d391' : '#d6bcfa');
      ctx.beginPath();
      ctx.arc(8.5, -20, isBoss ? 5.8 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = orbColor;
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (vt === 'axe_goblin' || vt === 'boss_rock' || vt === 'boss_bear') {
      // 战斧 / 狼牙重锤
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 4); ctx.lineTo(4, -17);
      ctx.stroke();
      ctx.fillStyle = vt === 'boss_bear' ? '#4a5568' : '#cbd5e0';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      if (vt === 'boss_bear') {
        roundRectPath(ctx, -3, -23, 14, 10, 3);
      } else {
        ctx.beginPath();
        ctx.moveTo(4, -18); ctx.lineTo(14, -22); ctx.quadraticCurveTo(17, -14, 13, -9); ctx.lineTo(4, -12); ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    } else {
      // 剑修/重傀/长老/魔将：明亮粗描边长剑！
      const bladeLen = isHeavy || isBoss ? 22 : 17;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 5.4;
      ctx.beginPath(); ctx.moveTo(1, 2); ctx.lineTo(6, -bladeLen); ctx.stroke();

      ctx.strokeStyle = vt === 'elixir' || vt === 'captain' ? '#fef08a' : '#e2e8f0';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(1, 2); ctx.lineTo(6, -bladeLen); ctx.stroke();

      // 护手剑格
      ctx.strokeStyle = '#d69e2e';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-2, -1); ctx.lineTo(6, 1); ctx.stroke();
    }

    ctx.restore();
  }

  _drawCartoonFace(ctx, y, angry, eyeColor) {
    // 大眼 + 生动嘴型（对标参考图逗趣清晰表情）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(2.5, y - 1, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeColor || '#17110e';
    ctx.beginPath();
    ctx.arc(3.2, y - 1, 1.2, 0, Math.PI * 2);
    ctx.fill();

    if (angry) {
      ctx.strokeStyle = '#17110e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0.2, y - 4); ctx.lineTo(5, y - 2.6);
      ctx.stroke();
    }

    // 嘴巴
    ctx.fillStyle = '#17110e';
    ctx.beginPath();
    ctx.arc(2.5, y + 3.2, 2.1, 0, Math.PI);
    ctx.fill();
  }

  _drawAfterimages(ctx, list) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const img = spriteStore.getSprite(resolveSpriteId(g));
      if (!img) continue;
      const alpha = Math.max(0, (g.life / g.maxLife) * 0.46);
      const baseSize = g.isBoss ? 64 : 58;
      const drawSize = Math.round(baseSize * Math.min(1.9, g.scale));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(g.x, g.y + 10);
      ctx.scale(compX * boost, boost);
      ctx.rotate(g.tilt || 0);
      ctx.drawImage(img, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
      ctx.restore();
    }
  }

  _drawHitSparks(ctx, sparks) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const alpha = Math.max(0, sp.life / sp.maxLife);
      const spd = Math.hypot(sp.vx, sp.vy) || 1;
      const tailLen = sp.len * 1.45;
      const tx = sp.x - (sp.vx / spd) * tailLen;
      const ty = sp.y - (sp.vy / spd) * tailLen;

      // 外层霓虹辉光拖尾
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = sp.color || '#fbd38d';
      ctx.lineWidth = 5.4 * boost;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();

      // 内芯炽白火花锋芒
      ctx.globalAlpha = alpha * 0.96;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0 * boost;
      ctx.beginPath();
      ctx.moveTo(tx * 0.35 + sp.x * 0.65, ty * 0.35 + sp.y * 0.65);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();

      // 初生帧十字耀斑星爆
      if (alpha > 0.62 && (i % 2 === 0)) {
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.scale(compX * boost, boost);
        const f = 5.5 * alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -f); ctx.lineTo(f * 0.22, -f * 0.22);
        ctx.lineTo(f, 0); ctx.lineTo(f * 0.22, f * 0.22);
        ctx.lineTo(0, f); ctx.lineTo(-f * 0.22, f * 0.22);
        ctx.lineTo(-f, 0); ctx.lineTo(-f * 0.22, -f * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  _drawSlashArcs(ctx, arcs) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i];
      const progress = 1 - a.life / a.maxLife;
      const alpha = Math.max(0, a.life / a.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(a.x, a.y);
      ctx.scale(a.dir * compX * boost, boost);
      ctx.lineCap = 'round';

      if (a.slashType === 'claw') {
        // 妖狼三道猩红发光撕裂爪痕
        ctx.rotate(-0.42);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = -1; k <= 1; k++) {
          const ox = k * 7.5;
          const len = a.radius * (0.95 + progress * 0.42);
          ctx.strokeStyle = a.color || '#fc8181';
          ctx.lineWidth = 6.2 * alpha + 1.5;
          ctx.beginPath();
          ctx.moveTo(ox - len * 0.5, -len * 0.45);
          ctx.quadraticCurveTo(ox + 6, 0, ox + len * 0.48, len * 0.52);
          ctx.stroke();

          ctx.strokeStyle = '#fff5f5';
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(ox - len * 0.42, -len * 0.38);
          ctx.quadraticCurveTo(ox + 5, 0, ox + len * 0.4, len * 0.44);
          ctx.stroke();
        }
      } else if (a.slashType === 'heavy') {
        // 玄甲重傀 / 重锤：霸气赤金流光冲击重弧
        const r = a.radius * (0.92 + progress * 0.40);
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.58, Math.PI * 0.50);
        ctx.strokeStyle = a.color || '#f6ad55';
        ctx.lineWidth = 14 * alpha + 3;
        ctx.globalAlpha = alpha * 0.55;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.92;
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.52, Math.PI * 0.45);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 6.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-4, 0, r + 2, -Math.PI * 0.36, Math.PI * 0.32);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else {
        // 青云剑修 / 护法：电影级三层霓虹青金月牙剑气 + 弧尖飞散星芒
        const r = a.radius * (0.94 + progress * 0.36);
        ctx.globalCompositeOperation = 'lighter';

        // 1. 宽幅流光外晕
        ctx.globalAlpha = alpha * 0.50;
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.56, Math.PI * 0.50);
        ctx.strokeStyle = a.color || '#5eead4';
        ctx.lineWidth = 13 * alpha + 2.5;
        ctx.stroke();

        // 2. 高饱和主剑气弧
        ctx.globalAlpha = alpha * 0.92;
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.50, Math.PI * 0.44);
        ctx.strokeStyle = a.color || '#81e6d9';
        ctx.lineWidth = 5.2;
        ctx.stroke();

        // 3. 炽白凌厉剑锋高光
        ctx.beginPath();
        ctx.arc(-4, 0, r + 3.5, -Math.PI * 0.38, Math.PI * 0.32);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 4. 弧尖飞散荧光星芒
        ctx.fillStyle = '#ffffff';
        for (let s = 0; s < 3; s++) {
          const ang = -0.35 + s * 0.35 + progress * 0.4;
          const sx = -4 + Math.cos(ang) * (r + 5 + s * 2);
          const sy = Math.sin(ang) * (r + 5 + s * 2);
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2 * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  _drawProjectiles(ctx, projectiles) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const trailColor = p.kind === 'thunder_orb'
        ? '#d6bcfa'
        : (p.kind === 'frost' ? '#90cdf4' : (p.kind === 'fox_fire' ? '#f6ad55' : (p.kind === 'venom' ? '#68d391' : '#5eead4')));

      // 电影级 lighter 流光彗星拖尾
      if (p.trail && p.trail.length > 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let t = 1; t < p.trail.length; t++) {
          const ratio = t / p.trail.length;
          // 外晕宽光带
          ctx.globalAlpha = ratio * 0.45;
          ctx.strokeStyle = trailColor;
          ctx.lineWidth = (p.kind === 'thunder_orb' ? 11 : 6.2) * ratio * boost;
          ctx.beginPath();
          ctx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
          ctx.stroke();

          // 内芯炽白丝线
          ctx.globalAlpha = ratio * 0.85;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = (p.kind === 'thunder_orb' ? 3.5 : 2.0) * ratio * boost;
          ctx.beginPath();
          ctx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 弹头在 1:1 屏幕等比空间内绘制，圆润锋利不变形
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(compX * boost, boost);

      // 视觉速度角补偿（修正横向缩放后的飞行朝向）
      let visAngle = p.angle || 0;
      if (p.trail && p.trail.length >= 2) {
        const prev = p.trail[p.trail.length - 2];
        const dx = (p.x - prev.x) / Math.max(0.05, compX);
        const dy = p.y - prev.y;
        if (Math.hypot(dx, dy) > 0.01) visAngle = Math.atan2(dy, dx);
      }

      if (p.kind === 'arrow') {
        ctx.rotate(visAngle);
        ctx.globalCompositeOperation = 'lighter';
        // 翠金灵气箭辉
        const ag = ctx.createRadialGradient(8, 0, 1, 8, 0, 13);
        ag.addColorStop(0, '#ffffff');
        ag.addColorStop(0.45, 'rgba(94, 234, 212, 0.85)');
        ag.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(8, 0, 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(11, 0); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();

        // 灵羽箭尾与璀璨箭头
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-17, -4.5); ctx.lineTo(-8, 0); ctx.lineTo(-17, 4.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(6, -4.5); ctx.lineTo(6, 4.5); ctx.closePath(); ctx.fill();
      } else if (p.kind === 'thunder_orb') {
        ctx.rotate(p.spin || 0);
        ctx.globalCompositeOperation = 'lighter';
        // 紫霄雷球高压光晕
        const tg = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
        tg.addColorStop(0, '#ffffff');
        tg.addColorStop(0.35, '#d6bcfa');
        tg.addColorStop(0.7, 'rgba(159, 122, 234, 0.65)');
        tg.addColorStop(1, 'rgba(159, 122, 234, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();

        // 炽白电核
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, Math.PI * 2); ctx.fill();

        // 5 道高频跃动金紫电弧
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.9;
        for (let k = 0; k < 5; k++) {
          ctx.rotate((Math.PI * 2) / 5);
          ctx.beginPath();
          ctx.moveTo(6, -2);
          ctx.lineTo(12, 1.5);
          ctx.lineTo(16, -3);
          ctx.stroke();
        }
      } else if (p.kind === 'frost') {
        ctx.rotate(visAngle);
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.5, 'rgba(144, 205, 244, 0.8)');
        fg.addColorStop(1, 'rgba(144, 205, 244, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#e6fffa';
        ctx.strokeStyle = '#63b3ed';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(13, 0); ctx.lineTo(0, -5.5); ctx.lineTo(-10, 0); ctx.lineTo(0, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        const orbC = p.kind === 'venom' ? '#68d391' : (p.kind === 'fox_fire' ? '#f6ad55' : '#fc8181');
        const og = ctx.createRadialGradient(0, 0, 1, 0, 0, 13);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.45, orbC);
        og.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = og;
        ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawDustPuffs(ctx, puffs) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    for (let i = 0; i < puffs.length; i++) {
      const d = puffs[i];
      const alpha = Math.max(0, (d.life / d.maxLife) * 0.44);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(d.x, d.y);
      ctx.scale(compX * boost, boost);
      ctx.beginPath();
      ctx.arc(0, 0, d.r, 0, Math.PI * 2);
      ctx.fillStyle = '#f5e8d2';
      ctx.fill();
      ctx.restore();
    }
  }

  _drawArenaEffects(ctx, effects) {
    const compX = this._charAspectCompX || 1;
    const boost = this._charBoostScale || 1;
    for (let i = 0; i < effects.length; i++) {
      const ef = effects[i];
      const alpha = Math.max(0, ef.life / ef.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'lighter';

      if (ef.type === 'shockwave') {
        // 双层电影级发光气浪冲击波
        const rx = ef.radius;
        const ry = ef.radius * 0.48;
        ctx.fillStyle = ef.color || '#fbd38d';
        ctx.globalAlpha = alpha * 0.16;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha * 0.82;
        ctx.strokeStyle = ef.color || '#fbd38d';
        ctx.lineWidth = 6.5 * alpha + 2.0;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.type === 'muzzle') {
        // 放射状四瓣十字星芒闪爆
        ctx.translate(ef.x, ef.y);
        ctx.scale(compX * boost, boost);
        const r = ef.radius * 1.45;
        const mg = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.6);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.5, ef.color || '#fef08a');
        mg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.3); ctx.lineTo(r * 0.2, -r * 0.2);
        ctx.lineTo(r * 1.3, 0); ctx.lineTo(r * 0.2, r * 0.2);
        ctx.lineTo(0, r * 1.3); ctx.lineTo(-r * 0.2, r * 0.2);
        ctx.lineTo(-r * 1.3, 0); ctx.lineTo(-r * 0.2, -r * 0.2);
        ctx.closePath();
        ctx.fill();
      } else if (ef.type === 'lightning') {
        // 通天三层九霄紫金天雷 + 分叉电弧 + 落点爆裂雷环
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const drawBolt = () => {
          ctx.beginPath();
          ctx.moveTo(ef.x - 10 * compX, -140);
          ctx.lineTo(ef.x + 12 * compX, ef.y - 78);
          ctx.lineTo(ef.x - 9 * compX, ef.y - 42);
          ctx.lineTo(ef.x + 8 * compX, ef.y - 18);
          ctx.lineTo(ef.x, ef.y);
          // 两条分叉细雷
          ctx.moveTo(ef.x + 12 * compX, ef.y - 78);
          ctx.lineTo(ef.x + 30 * compX, ef.y - 48);
          ctx.moveTo(ef.x - 9 * compX, ef.y - 42);
          ctx.lineTo(ef.x - 26 * compX, ef.y - 14);
        };
        drawBolt();
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = ef.color || '#9f7aea';
        ctx.lineWidth = 14 * compX * boost;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = '#e9d8fd';
        ctx.lineWidth = 5.5 * compX * boost;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * compX * boost;
        ctx.stroke();

        // 落点高压雷环
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y + 4, (28 * (1.2 - alpha * 0.4)) * compX * boost, 11 * boost, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (ef.type === 'sword_wave') {
        // 青云剑修·御剑穿心：三道叠影青金月牙巨型穿透剑气 + 贯屏碧金流光束 + 星屑
        const progress = 1 - alpha;
        const curX = ef.x + (ef.endX - ef.x) * Math.min(1, progress * 1.18);
        const grad = ctx.createLinearGradient(ef.x, ef.y, curX, ef.y);
        grad.addColorStop(0, 'rgba(94, 234, 212, 0)');
        grad.addColorStop(0.55, 'rgba(94, 234, 212, 0.52)');
        grad.addColorStop(0.88, 'rgba(254, 240, 138, 0.85)');
        grad.addColorStop(1, '#ffffff');

        // 宽幅流光外束
        ctx.strokeStyle = grad;
        ctx.lineWidth = (24 * alpha + 6) * boost;
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.58;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(curX, ef.y);
        ctx.stroke();

        // 炽白剑心光束
        ctx.globalAlpha = alpha * 0.96;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (5.5 * alpha + 1.5) * boost;
        ctx.beginPath();
        ctx.moveTo(ef.x * 0.3 + curX * 0.7, ef.y);
        ctx.lineTo(curX, ef.y);
        ctx.stroke();

        // 三道叠影月牙巨型剑锋（1:1 比例不拉扁！）
        ctx.save();
        ctx.translate(curX, ef.y);
        ctx.scale(compX * boost, boost);
        const offsets = [-22, -10, 0];
        const radii = [22, 29, 34];
        for (let k = 0; k < 3; k++) {
          ctx.globalAlpha = alpha * (0.45 + k * 0.25);
          ctx.strokeStyle = k === 2 ? '#fef08a' : '#5eead4';
          ctx.lineWidth = k === 2 ? 7.5 : 4.5;
          ctx.beginPath();
          ctx.arc(offsets[k] - 12, 0, radii[k], -Math.PI * 0.48, Math.PI * 0.48);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(offsets[k] - 10, 0, radii[k] + 2, -Math.PI * 0.36, Math.PI * 0.36);
          ctx.stroke();
        }
        ctx.restore();
      } else if (ef.type === 'chain_lightning' && ef.points && ef.points.length >= 2) {
        // 紫霄雷修·九霄链雷：双股高频跃动高压紫白闪电链 + 节点爆环星芒
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const jit = Math.sin(this.time * 65) * 6;
        const drawChain = (offset) => {
          ctx.beginPath();
          for (let k = 0; k < ef.points.length - 1; k++) {
            const p0 = ef.points[k];
            const p1 = ef.points[k + 1];
            const mx = (p0.x + p1.x) / 2;
            const my = (p0.y + p1.y) / 2 - 14 + offset;
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(mx - 8 * compX, my + jit);
            ctx.lineTo(mx + 8 * compX, my + 12 - jit);
            ctx.lineTo(p1.x, p1.y);
          }
        };

        drawChain(0);
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = '#9f7aea';
        ctx.lineWidth = 12 * boost;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.94;
        ctx.strokeStyle = '#e9d8fd';
        ctx.lineWidth = 4.6 * boost;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0 * boost;
        ctx.stroke();

        // 第二股细金电蛇
        drawChain(7);
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.8 * boost;
        ctx.stroke();

        // 每个命中点爆裂闪光环 + 十字耀斑
        for (let k = 1; k < ef.points.length; k++) {
          const pt = ef.points[k];
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.scale(compX * boost, boost);
          const rr = 14 * alpha + 5;
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.strokeStyle = '#e9d8fd';
          ctx.lineWidth = 2.6;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(0, -rr); ctx.lineTo(rr * 0.18, -rr * 0.18);
          ctx.lineTo(rr, 0); ctx.lineTo(rr * 0.18, rr * 0.18);
          ctx.lineTo(0, rr); ctx.lineTo(-rr * 0.18, rr * 0.18);
          ctx.lineTo(-rr, 0); ctx.lineTo(-rr * 0.18, -rr * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (ef.type === 'lotus_heal') {
        // 金丹真传·青莲护脉：旋转发光翠金八瓣仙莲法阵 + 上升翡翠治愈灵珠
        const r = ef.radius + (ef.maxRadius - ef.radius) * (1 - alpha);
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.scale(1, 0.48);

        // 柔和翡翠法阵底晕
        const lg = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 1.15);
        lg.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
        lg.addColorStop(0.55, 'rgba(104, 211, 145, 0.24)');
        lg.addColorStop(1, 'rgba(104, 211, 145, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // 双层仙阵外环
        ctx.strokeStyle = '#68d391';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        // 旋转八瓣翠金莲花
        for (let p = 0; p < 8; p++) {
          const ang = (p * Math.PI) / 4 + (1 - alpha) * 1.1;
          ctx.beginPath();
          ctx.ellipse(Math.cos(ang) * r * 0.52, Math.sin(ang) * r * 0.52, r * 0.36, r * 0.15, ang, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(154, 230, 180, 0.22)';
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.0;
          ctx.stroke();
        }
        ctx.restore();

        // 8 颗冉冉升起的治愈翡翠灵珠
        for (let orb = 0; orb < 8; orb++) {
          const ang = orb * 0.785 + this.time * 1.8;
          const ox = ef.x + Math.cos(ang) * r * 0.65;
          const oy = ef.y + Math.sin(ang) * r * 0.28 - (1 - alpha) * 42;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(compX * boost, boost);
          ctx.fillStyle = orb % 2 === 0 ? '#9ae6d4' : '#fef08a';
          ctx.beginPath();
          ctx.arc(0, 0, 2.8 * alpha + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  _drawDamageTexts(ctx, texts) {
    const compX = this._charAspectCompX || 1;
    const boost = Math.max(0.95, Math.min(1.42, this._charBoostScale || 1));
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const lifeRatio = Math.max(0, t.life / t.maxLife);
      const alpha = Math.min(1, lifeRatio * 1.45);
      // 刚弹出时微微 Q 弹放大，打击感十足
      const pop = lifeRatio > 0.82 ? (1 + (lifeRatio - 0.82) * 1.8) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);
      ctx.scale(compX * boost * pop, boost * pop);
      ctx.font = t.isBig
        ? '900 17px "Songti SC", "STSong", sans-serif'
        : '900 12.5px sans-serif';
      ctx.lineWidth = t.isBig ? 4.4 : 3.2;
      ctx.strokeStyle = '#180d0b';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color || '#ffffff';
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * 复用对战同一套卡通骨骼绘制逻辑渲染兵种头像（用于宗门修炼页 100% 统一建模）
   */
  renderUnitPortrait(ctx, width, height, visualType) {
    ctx.clearRect(0, 0, width, height);
    // 淡淡的石板演武场圆角底衬，呼应对战场景
    roundRectPath(ctx, 2, 2, width - 4, height - 4, 12);
    ctx.fillStyle = '#6c6a64';
    ctx.fill();
    ctx.strokeStyle = '#252320';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 底部椭圆阴影
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.78, width * 0.28, height * 0.08, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15,13,12,0.34)';
    ctx.fill();

    ctx.save();
    const isCatapult = visualType === 'catapult';
    const scale = isCatapult ? (width / 74) : (width / 66);
    ctx.translate(width * (isCatapult ? 0.56 : 0.48), isCatapult ? height * 0.72 : height * 0.80);
    ctx.scale(scale, scale);

    const mockUnit = {
      uid: 1,
      side: 'ally',
      visualType,
      animState: 'idle',
      walkPhase: 0,
      attackAnim: 0,
      enraged: false,
      isBoss: false
    };
    if (isCatapult) {
      this._drawCatapultUnit(ctx, mockUnit, 0);
    } else {
      this._drawHumanoidUnit(ctx, mockUnit, -0.12, 2.2);
    }
    ctx.restore();
  }
}

module.exports = {
  GameRenderer,
  computeLayout
};
