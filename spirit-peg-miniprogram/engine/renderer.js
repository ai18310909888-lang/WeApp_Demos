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
 * 计算 100% 全屏横版云海仙宫演武场视口
 */
function computeLayout(canvasW, canvasH) {
  const isWide = canvasW / Math.max(1, canvasH) >= 1.1;
  const pad = 4;
  const availW = Math.max(160, canvasW - pad * 2);
  const availH = Math.max(120, canvasH - pad * 2);

  const arenaScale = Math.min(availW / ARENA_W, availH / ARENA_H);
  const arenaDrawW = ARENA_W * arenaScale;
  const arenaDrawH = ARENA_H * arenaScale;
  const arenaRect = {
    x: (canvasW - arenaDrawW) / 2,
    y: (canvasH - arenaDrawH) / 2,
    w: arenaDrawW,
    h: arenaDrawH,
    scale: arenaScale
  };
  return { isWide, arenaRect };
}

class GameRenderer {
  constructor() {
    this.time = 0;
  }

  render(ctx, canvasWidth, canvasHeight, state) {
    if (!ctx || !canvasWidth || !canvasHeight) return;
    this.time += 1 / 60;

    const layout = computeLayout(canvasWidth, canvasHeight);
    const ar = layout.arenaRect;

    ctx.save();
    // 整体云海玄夜紫金底衬
    const bg = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    bg.addColorStop(0, '#130c18');
    bg.addColorStop(1, '#1c121b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // 100% 全屏云海赤金仙宫演武场
    ctx.save();
    roundRectPath(ctx, ar.x, ar.y, ar.w, ar.h, 14);
    ctx.clip();
    let shakeX = 0;
    let shakeY = 0;
    if (state.battle && state.battle.screenShake > 0) {
      const mag = state.battle.screenShake * 10;
      shakeX = Math.sin(this.time * 95) * mag;
      shakeY = Math.cos(this.time * 80) * mag * 0.7;
    }
    ctx.translate(ar.x + shakeX, ar.y + shakeY);
    ctx.scale(ar.scale, ar.scale);
    this._drawArena(ctx, state);
    ctx.restore();

    // 极细鎏金仙宫玉框描边（告别粗黑塑料框）
    ctx.strokeStyle = 'rgba(246, 206, 120, 0.58)';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, ar.x, ar.y, ar.w, ar.h, 14);
    ctx.stroke();

    ctx.restore();
  }

  // =====================================================================
  // 一、云海赤金仙宫问道台 + 2.5D 高清修仙兵团 + 天降流光与三连法阵
  // =====================================================================
  _drawArena(ctx, state) {
    const { battle, phase, timeLeft, hazard } = state;

    // 1. 顶部云海赤金仙穹远景
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_TOP + 8);
    skyGrad.addColorStop(0, '#191026');
    skyGrad.addColorStop(0.55, '#341e32');
    skyGrad.addColorStop(1, '#683b32');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, ARENA_W, GROUND_TOP + 8);

    // 天际暖金霞光辉晕
    const sunGrad = ctx.createRadialGradient(ARENA_W * 0.5, GROUND_TOP + 2, 12, ARENA_W * 0.5, GROUND_TOP + 2, 240);
    sunGrad.addColorStop(0, 'rgba(254, 215, 130, 0.42)');
    sunGrad.addColorStop(0.5, 'rgba(237, 137, 54, 0.16)');
    sunGrad.addColorStop(1, 'rgba(237, 137, 54, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, ARENA_W, GROUND_TOP + 8);

    // 远景仙山连绵剪影 + 仙宫飞檐剪影
    ctx.save();
    ctx.fillStyle = 'rgba(32, 18, 36, 0.58)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_TOP);
    ctx.quadraticCurveTo(90, 26, 185, 52);
    ctx.quadraticCurveTo(285, 22, 380, 48);
    ctx.quadraticCurveTo(495, 18, 640, 56);
    ctx.lineTo(640, GROUND_TOP + 6);
    ctx.lineTo(0, GROUND_TOP + 6);
    ctx.closePath();
    ctx.fill();

    // 中央远景赤金仙宫重檐轮廓
    const px = ARENA_W * 0.5;
    ctx.fillStyle = 'rgba(46, 22, 30, 0.78)';
    ctx.beginPath();
    ctx.moveTo(px - 62, 54);
    ctx.quadraticCurveTo(px, 34, px + 62, 54);
    ctx.lineTo(px + 48, 56);
    ctx.lineTo(px + 48, 72);
    ctx.lineTo(px - 48, 72);
    ctx.lineTo(px - 48, 56);
    ctx.closePath();
    ctx.fill();
    // 飞檐鎏金高光丝线
    ctx.strokeStyle = 'rgba(253, 224, 146, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 64, 54);
    ctx.quadraticCurveTo(px, 34, px + 64, 54);
    ctx.stroke();

    // 缥缈流动云海（柔和水平缓慢漂移）
    const cloudShift = (this.time * 9) % 160;
    ctx.fillStyle = 'rgba(255, 238, 206, 0.14)';
    for (let i = -1; i < 6; i++) {
      const cx = i * 145 + cloudShift;
      ctx.beginPath();
      ctx.ellipse(cx, GROUND_TOP - 2, 68, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 42, GROUND_TOP + 2, 46, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 仙宫玉栏金边腰线
    const railGrad = ctx.createLinearGradient(0, GROUND_TOP - 4, 0, GROUND_TOP + 5);
    railGrad.addColorStop(0, '#e6bd73');
    railGrad.addColorStop(0.5, '#9d6b38');
    railGrad.addColorStop(1, '#583b24');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, GROUND_TOP - 3, ARENA_W, 6);

    // 2. 暖玉汉白玉问道石台地板（温润清雅，绝佳衬托 2.5D 角色）
    const floorGrad = ctx.createLinearGradient(0, GROUND_TOP, 0, ARENA_H);
    floorGrad.addColorStop(0, '#807972');
    floorGrad.addColorStop(0.5, '#726c68');
    floorGrad.addColorStop(1, '#585150');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, GROUND_TOP + 3, ARENA_W, ARENA_H - GROUND_TOP);

    const rowDefs = [
      { y: GROUND_TOP + 4, h: 76, offset: 0, w: 106 },
      { y: GROUND_TOP + 80, h: 76, offset: -52, w: 108 },
      { y: GROUND_TOP + 156, h: 76, offset: -18, w: 110 }
    ];
    const jadeTones = ['#908880', '#877f78', '#968e86', '#827a74'];

    rowDefs.forEach((row, rIdx) => {
      for (let x = row.offset, c = 0; x < ARENA_W + 60; x += row.w, c++) {
        const tone = jadeTones[(rIdx * 5 + c * 3) % jadeTones.length];
        roundRectPath(ctx, x + 2, row.y + 2, row.w - 4, row.h - 4, 14);
        ctx.fillStyle = tone;
        ctx.fill();

        // 暖玉顶部微光高光线
        ctx.strokeStyle = 'rgba(255, 244, 218, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 16, row.y + 3.5);
        ctx.lineTo(x + row.w - 16, row.y + 3.5);
        ctx.stroke();

        // 优雅细鎏金暗纹接缝（取代粗黑块）
        roundRectPath(ctx, x + 2, row.y + 2, row.w - 4, row.h - 4, 14);
        ctx.strokeStyle = 'rgba(42, 28, 22, 0.42)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    });

    // 地面中央极淡旋转太极八卦金纹（仙气氛围）
    ctx.save();
    ctx.translate(ARENA_W * 0.5, (GROUND_TOP + GROUND_BOTTOM) * 0.5 + 4);
    ctx.scale(1, 0.48);
    ctx.rotate(this.time * 0.14);
    ctx.strokeStyle = 'rgba(253, 224, 146, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 92, Math.sin(ang) * 92);
      ctx.lineTo(Math.cos(ang) * 114, Math.sin(ang) * 114);
      ctx.stroke();
    }
    ctx.restore();

    // 底部汉白玉台缘 + 鎏金镶边
    ctx.fillStyle = '#3d302d';
    ctx.fillRect(0, GROUND_BOTTOM + 6, ARENA_W, ARENA_H - GROUND_BOTTOM);
    ctx.strokeStyle = 'rgba(246, 206, 120, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_BOTTOM + 6);
    ctx.lineTo(ARENA_W, GROUND_BOTTOM + 6);
    ctx.stroke();

    // 左侧赤金仙门结界灵光幕
    const gateGrad = ctx.createLinearGradient(0, GROUND_TOP, 52, GROUND_TOP);
    gateGrad.addColorStop(0, 'rgba(251, 211, 141, 0.34)');
    gateGrad.addColorStop(0.5, 'rgba(237, 137, 54, 0.12)');
    gateGrad.addColorStop(1, 'rgba(251, 211, 141, 0)');
    ctx.fillStyle = gateGrad;
    ctx.fillRect(0, GROUND_TOP + 3, 52, GROUND_BOTTOM - GROUND_TOP + 3);

    // Boss 地面预警红圈（底层）
    if (battle.bossWarning) {
      const w = battle.bossWarning;
      const ratio = 1 - w.timer / w.maxTimer;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 6, w.radius, w.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(229, 62, 62, ${0.18 + ratio * 0.28})`;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#fc8181';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 6, w.radius * ratio, w.radius * 0.52 * ratio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff5f5';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#1a0a08';
      ctx.lineWidth = 3;
      ctx.font = 'bold 12px "Songti SC", "STSong", serif';
      ctx.textAlign = 'center';
      ctx.strokeText(`⚡ ${w.name} · 点圈御风闪避！`, w.x, w.y - w.radius * 0.52 - 6);
      ctx.fillText(`⚡ ${w.name} · 点圈御风闪避！`, w.x, w.y - w.radius * 0.52 - 6);
      ctx.restore();
    }

    // 落地圆烟尘
    this._drawDustPuffs(ctx, battle.dustPuffs);

    // 地面冲击波、青莲法阵、穿透剑气与闪电链
    this._drawArenaEffects(ctx, battle.effects);

    // 天降赤金流光柱（起卦召兵瞬间从云海天穹直落！）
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

    // 近战弧形剑气 / 妖爪 / 重锤
    this._drawSlashArcs(ctx, battle.slashArcs);

    // 抛物线发光弹道
    this._drawProjectiles(ctx, battle.projectiles);

    // 命中高速火花粒子
    this._drawHitSparks(ctx, battle.hitSparks || []);

    // 伤害与绝技飘字
    this._drawDamageTexts(ctx, battle.damageTexts);

    // 天命三连 / 阴阳合璧全屏仙宫播报
    if (battle.divinationBanner) {
      this._drawDivinationBanner(ctx, battle.divinationBanner);
    }

    // 顶部仙宫战况 HUD（含天象灵符标签）
    this._drawArenaHUD(ctx, battle, phase, timeLeft, hazard);
  }

  _drawSkyBeams(ctx, beams) {
    ctx.save();
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      const alpha = Math.max(0, bm.life / bm.maxLife);
      const w = (bm.isTriple ? 30 : 18) * (0.4 + alpha * 0.6);
      const grad = ctx.createLinearGradient(bm.x, 0, bm.x, bm.y + 10);
      grad.addColorStop(0, 'rgba(255, 250, 224, 0)');
      grad.addColorStop(0.5, bm.color || '#fbd38d');
      grad.addColorStop(1, '#ffffff');
      ctx.globalAlpha = alpha * 0.82;
      ctx.fillStyle = grad;
      ctx.fillRect(bm.x - w / 2, 0, w, bm.y + 10);

      // 落地仙阵光圈
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = bm.isTriple ? 3 : 2;
      ctx.beginPath();
      ctx.ellipse(bm.x, bm.y + 6, w * 1.15, w * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawDivinationBanner(ctx, banner) {
    const alpha = Math.min(1, (banner.life / banner.maxLife) * 2.2);
    const scale = 0.92 + (1 - Math.min(1, banner.life / banner.maxLife)) * 0.08;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ARENA_W / 2, GROUND_TOP + 46);
    ctx.scale(scale, scale);

    // 若为天命三连，背景绽放璀璨旋转赤金仙印环
    if (banner.isTriple) {
      ctx.save();
      ctx.rotate(this.time * 1.4);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 仙宫云纱金边横幅
    const bw = banner.isTriple ? 340 : 250;
    const bh = 44;
    const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    bg.addColorStop(0, 'rgba(38, 16, 22, 0)');
    bg.addColorStop(0.2, 'rgba(54, 22, 26, 0.86)');
    bg.addColorStop(0.5, 'rgba(92, 38, 28, 0.92)');
    bg.addColorStop(0.8, 'rgba(54, 22, 26, 0.86)');
    bg.addColorStop(1, 'rgba(38, 16, 22, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

    ctx.strokeStyle = 'rgba(254, 226, 146, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.36, -bh / 2);
    ctx.lineTo(bw * 0.36, -bh / 2);
    ctx.moveTo(-bw * 0.36, bh / 2);
    ctx.lineTo(bw * 0.36, bh / 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = banner.isTriple ? '900 17px "Songti SC", "STSong", serif' : '900 14px "Songti SC", "STSong", serif';
    ctx.strokeStyle = '#240c08';
    ctx.lineWidth = 3.2;
    ctx.strokeText(banner.title, 0, -1);
    ctx.fillStyle = banner.color || '#fef08a';
    ctx.fillText(banner.title, 0, -1);

    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(banner.sub, 0, 15);
    ctx.restore();
  }

  _drawArenaHUD(ctx, battle, phase, timeLeft, hazard) {
    const stats = battle.getArmyHpStats();

    // 左侧：我方碧玉赤金血条 + 山门护阵血量
    const barY = 10;
    const barW = 148;
    const barH = 14;
    roundRectPath(ctx, 12, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(22, 14, 24, 0.78)';
    ctx.fill();
    roundRectPath(ctx, 13.5, barY + 1.5, Math.max(0, (barW - 3) * (stats.allyPct / 100)), barH - 3, 5.5);
    const allyGrad = ctx.createLinearGradient(12, barY, 12 + barW, barY);
    allyGrad.addColorStop(0, '#2c7a7b');
    allyGrad.addColorStop(1, '#68d391');
    ctx.fillStyle = allyGrad;
    ctx.fill();
    roundRectPath(ctx, 12, barY, barW, barH, 7);
    ctx.strokeStyle = 'rgba(246, 206, 120, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fffaf0';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`仙门 ${stats.allyPct}%`, 18, barY + 10.5);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`护阵 ${Math.max(0, Math.round(battle.baseHp))}`, 14, barY + 26);

    // 右侧：敌方丹砂赤红进度条
    const rX = ARENA_W - barW - 12;
    roundRectPath(ctx, rX, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(22, 14, 24, 0.78)';
    ctx.fill();
    const eFillW = Math.max(0, (barW - 3) * (stats.enemyPct / 100));
    roundRectPath(ctx, rX + barW - 1.5 - eFillW, barY + 1.5, eFillW, barH - 3, 5.5);
    const eneGrad = ctx.createLinearGradient(rX, barY, rX + barW, barY);
    eneGrad.addColorStop(0, '#fc8181');
    eneGrad.addColorStop(1, '#c53030');
    ctx.fillStyle = eneGrad;
    ctx.fill();
    roundRectPath(ctx, rX, barY, barW, barH, 7);
    ctx.strokeStyle = 'rgba(246, 206, 120, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fff5f5';
    ctx.textAlign = 'right';
    ctx.fillText(`妖军 ${stats.enemyPct}%`, rX + barW - 6, barY + 10.5);

    if (hazard && hazard.label) {
      ctx.fillStyle = '#fbd38d';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`✦ ${hazard.label}`, rX + barW - 2, barY + 26);
    }

    // 正中：仙宫时辰倒计时
    const sec = Math.max(0, timeLeft || 0);
    const minStr = Math.floor(sec / 60);
    const secStr = String(sec % 60).padStart(2, '0');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1b0d14';
    ctx.lineWidth = 3;
    ctx.font = 'bold 14px "Songti SC", "STSong", serif';
    const timeText = phase === 'PREPARE' ? '✦ 点下方起卦召兵 ✦' : `${minStr}:${secStr}`;
    ctx.strokeText(timeText, ARENA_W / 2, barY + 12);
    ctx.fillText(timeText, ARENA_W / 2, barY + 12);

    // 正中下方：醒目妖王赤金血条
    if (stats.boss) {
      const bw = 216;
      const bh = 11;
      const bx = ARENA_W / 2 - bw / 2;
      const by = barY + 18;
      roundRectPath(ctx, bx, by, bw, bh, 5.5);
      ctx.fillStyle = 'rgba(28, 12, 16, 0.86)';
      ctx.fill();
      roundRectPath(ctx, bx + 1.5, by + 1.5, Math.max(0, (bw - 3) * (stats.boss.pct / 100)), bh - 3, 4);
      ctx.fillStyle = stats.boss.enraged ? '#b794f4' : '#e53e3e';
      ctx.fill();
      roundRectPath(ctx, bx, by, bw, bh, 5.5);
      ctx.strokeStyle = 'rgba(251, 211, 141, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx - 1, by + bh / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = stats.boss.enraged ? '#e9d8fd' : '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#9b2c2c';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = stats.boss.enraged ? '#e9d8fd' : '#fde68a';
      ctx.strokeStyle = '#140808';
      ctx.lineWidth = 2.5;
      ctx.font = 'bold 10.5px "Songti SC", "STSong", serif';
      const label = `${stats.boss.name}${stats.boss.enraged ? ' [狂暴]' : ''} · ${stats.boss.pct}%`;
      ctx.strokeText(label, ARENA_W / 2, by + bh + 12);
      ctx.fillText(label, ARENA_W / 2, by + bh + 12);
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

    const spriteId = resolveSpriteId(u);
    const spriteImg = spriteStore.getSprite(spriteId);

    if (spriteImg) {
      const baseSize = u.isBoss ? 62 : 58;
      const drawSize = Math.round(baseSize * Math.min(1.9, scale));
      const footY = u.y + 10;
      const totalZ = zHeight + (u.lungeY || 0);
      const shScale = Math.max(0.4, 1 - totalZ / 130);

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. 落地柔和椭圆阴影（随扑击小腾空与击飞高度实时缩放）
      ctx.beginPath();
      ctx.ellipse(u.x + lungeX * 0.65, footY, drawSize * 0.30 * shScale, drawSize * 0.10 * shScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(15, 12, 10, ${0.42 * shScale})`;
      ctx.fill();

      // 2. 护法长老青光环 / 金冠巨擘金环 / Boss 专属旋转光阵（动态转动虚线环！）
      if (!isDying && (u.isCaptain || u.tier >= 3 || u.isBoss)) {
        ctx.save();
        const ringColor = u.isBoss
          ? (u.enraged ? '#d6bcfa' : '#fc8181')
          : (u.isCaptain ? '#5eead4' : '#f6ad55');
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = u.isBoss ? 2.6 : 2.1;
        ctx.beginPath();
        ctx.ellipse(u.x + lungeX * 0.55, footY, drawSize * 0.38, drawSize * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (u.isBoss || u.isCaptain) {
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -this.time * 28;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(u.x + lungeX * 0.55, footY, drawSize * 0.45, drawSize * 0.16, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (u.isBoss) {
          ctx.fillStyle = u.enraged ? 'rgba(183, 148, 244, 0.18)' : 'rgba(229, 62, 62, 0.14)';
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. 2.5D 高清角色自然踏步疾走 + 蓄力/突刺 + 受击弹性挤压（告别一蹦一跳）
      let atkTilt = 0;
      const walkStep = isWalking ? Math.abs(Math.sin(u.walkPhase)) : 0;
      let stretchY = isWalking
        ? 0.985 + walkStep * 0.035
        : 1 + Math.sin(this.time * 3.6 + u.uid) * 0.022;

      if (u.attackAnim > 0) {
        if (u.attackAnim < 0.34) {
          const t = u.attackAnim / 0.34;
          atkTilt = -0.20 * facing * t; // 蓄力后仰
          stretchY = 1 - 0.12 * t;       // 蓄力压低重心
        } else if (u.attackAnim < 0.64) {
          const t = (u.attackAnim - 0.34) / 0.30;
          const burst = Math.sin(t * Math.PI);
          atkTilt = (u.range >= 90 ? -0.12 : 0.28) * facing * burst;
          stretchY = 1 + 0.12 * burst;
        }
      }

      // 受击弹性压扁 + 后仰
      let hitTilt = 0;
      if (u.hitSquash > 0.02 && !isDying) {
        const sq = u.hitSquash;
        stretchY *= (1 - 0.18 * sq);
        hitTilt = -0.18 * facing * sq;
      }

      const squashX = 1 / Math.max(0.8, stretchY);
      const runTilt = isWalking ? (0.07 * facing + Math.sin(u.walkPhase) * 0.055) : 0;
      const runHop = isWalking ? walkStep * 1.8 : bob * 0.6;

      ctx.translate(u.x + lungeX, footY - totalZ - runHop);
      if (u.tumbleAngle) {
        ctx.rotate(u.tumbleAngle);
      } else {
        ctx.rotate(runTilt + atkTilt + hitTilt);
      }
      ctx.scale(squashX, stretchY);

      ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 4, drawSize, drawSize);

      // 蓄力起手聚气光珠（让玩家一眼看出角色正在蓄力出招！）
      if (u.attackAnim > 0.04 && u.attackAnim < 0.35 && !isDying) {
        const charge = u.attackAnim / 0.35;
        const glowR = (3.5 + charge * 6.5) * (u.isBoss ? 1.35 : 1);
        const gx = facing * drawSize * 0.26;
        const gy = -drawSize * 0.54;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(gx, gy, 1, gx, gy, glowR * 1.8);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, u.side === 'ally' ? '#81e6d9' : '#fc8181');
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(gx, gy, glowR * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 受击轮廓高光（只提亮角色本体不透明像素，绝对不出现白方块！）
      if (u.hitFlash > 0.22 && !isDying) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.68, u.hitFlash * 0.76);
        ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
        ctx.restore();
      }

      // 受击漫画红白撞击星芒
      if (u.hitFlash > 0.38 && !isDying) {
        const sparkR = 7 + u.hitFlash * 6;
        ctx.save();
        ctx.translate(facing * 4, -drawSize * 0.52);
        ctx.rotate(u.hitFlash * 2.4);
        ctx.fillStyle = '#fff5f5';
        ctx.strokeStyle = '#e53e3e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? sparkR : sparkR * 0.34;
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

      // 3.5 金盾护体光环 / 青莲加速风环 / 眩晕星环
      if (!isDying && u.shield > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(246, 224, 94, 0.85)';
        ctx.fillStyle = 'rgba(246, 224, 94, 0.14)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(u.x + lungeX, footY - zHeight - drawSize * 0.44, drawSize * 0.36, drawSize * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (!isDying && u.hasteTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(104, 211, 145, 0.82)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(u.x + lungeX, footY + 4, drawSize * 0.34, drawSize * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (!isDying && u.stunTimer > 0) {
        ctx.save();
        const sy = footY - zHeight - drawSize - 2;
        ctx.fillStyle = '#fef08a';
        for (let s = 0; s < 3; s++) {
          const ang = this.time * 7 + (s * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(u.x + lungeX + Math.cos(ang) * 11, sy + Math.sin(ang) * 3.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. 血条（含金色护盾叠加）+ 我方兵种专属金色怒气条
      const showHp = !isDying && !u.isBoss && (u.hp < u.maxHp || u.shield > 0);
      const showRage = !isDying && u.side === 'ally' && u.skillType && u.maxRage > 0;
      if (showHp || showRage) {
        const bw = Math.round(drawSize * 0.54);
        const bx = u.x + lungeX - bw / 2;
        const by = footY - zHeight - drawSize - 4;
        if (showHp) {
          ctx.fillStyle = '#140e0c';
          ctx.fillRect(bx - 1, by - 1, bw + 2, 5.5);
          ctx.fillStyle = u.side === 'ally' ? '#48bb78' : '#f56565';
          ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 3.5);
          if (u.shield > 0) {
            const shW = Math.min(bw, bw * (u.shield / u.maxHp));
            ctx.fillStyle = '#f6e05e';
            ctx.fillRect(bx, by, shW, 2.0);
          }
        }
        if (showRage) {
          const ry = showHp ? by + 5 : by + 1;
          const ragePct = Math.max(0, Math.min(1, (u.rage || 0) / u.maxRage));
          ctx.fillStyle = 'rgba(20, 14, 12, 0.85)';
          ctx.fillRect(bx - 1, ry - 0.5, bw + 2, 3.2);
          ctx.fillStyle = ragePct >= 1 ? (Math.sin(this.time * 16) > 0 ? '#ffffff' : '#fef08a') : '#f6ad55';
          ctx.fillRect(bx, ry, bw * ragePct, 2.2);
        }
      }

      // 5. 金冠巨擘头顶金冠标志 / 护法长老称号标
      if (!isDying && u.side === 'ally' && (u.tier >= 3 || u.isCaptain)) {
        const cx = u.x + lungeX;
        const cy = footY - zHeight - drawSize - 9;
        ctx.save();
        if (u.tier >= 3) {
          ctx.fillStyle = '#f6e05e';
          ctx.strokeStyle = '#18100c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy + 4);
          ctx.lineTo(cx - 9, cy - 4);
          ctx.lineTo(cx - 3.5, cy + 0.5);
          ctx.lineTo(cx, cy - 6);
          ctx.lineTo(cx + 3.5, cy + 0.5);
          ctx.lineTo(cx + 9, cy - 4);
          ctx.lineTo(cx + 8, cy + 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (u.isCaptain) {
          ctx.fillStyle = '#81e6d9';
          ctx.strokeStyle = '#0d1a17';
          ctx.lineWidth = 2.6;
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeText('护法', cx, cy + 2);
          ctx.fillText('护法', cx, cy + 2);
        }
        ctx.restore();
      }
      return;
    }

    // 兜底：精灵图尚未加载完成前的轻量矢量渲染
    ctx.save();
    ctx.globalAlpha = alpha;
    const shScale = Math.max(0.45, 1 - zHeight / 130);
    ctx.beginPath();
    ctx.ellipse(u.x + lungeX * 0.4, u.y + 8, (14 * scale) * shScale, (5.5 * scale) * shScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(15, 13, 12, ${0.34 * shScale})`;
    ctx.fill();

    ctx.translate(u.x + lungeX, u.y - zHeight - bob);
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
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const img = spriteStore.getSprite(resolveSpriteId(g));
      if (!img) continue;
      const alpha = Math.max(0, (g.life / g.maxLife) * 0.42);
      const baseSize = g.isBoss ? 62 : 58;
      const drawSize = Math.round(baseSize * Math.min(1.9, g.scale));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(g.x, g.y + 10);
      ctx.rotate(g.tilt || 0);
      ctx.drawImage(img, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
      ctx.restore();
    }
  }

  _drawHitSparks(ctx, sparks) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const alpha = Math.max(0, sp.life / sp.maxLife);
      const spd = Math.hypot(sp.vx, sp.vy) || 1;
      const tx = sp.x - (sp.vx / spd) * sp.len;
      const ty = sp.y - (sp.vy / spd) * sp.len;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#18100c';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();

      ctx.strokeStyle = sp.color || '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSlashArcs(ctx, arcs) {
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i];
      const progress = 1 - a.life / a.maxLife;
      const alpha = Math.max(0, a.life / a.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(a.x, a.y);
      ctx.scale(a.dir, 1);

      if (a.slashType === 'claw') {
        // 妖狼三道猩红平行爪痕撕裂
        ctx.rotate(-0.45);
        for (let k = -1; k <= 1; k++) {
          const ox = k * 7;
          const len = a.radius * (0.9 + progress * 0.35);
          ctx.strokeStyle = '#1a0808';
          ctx.lineWidth = 5.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ox - len * 0.5, -len * 0.45);
          ctx.quadraticCurveTo(ox + 5, 0, ox + len * 0.45, len * 0.5);
          ctx.stroke();

          ctx.strokeStyle = a.color;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(ox - len * 0.5, -len * 0.45);
          ctx.quadraticCurveTo(ox + 5, 0, ox + len * 0.45, len * 0.5);
          ctx.stroke();
        }
      } else if (a.slashType === 'heavy') {
        // 重锤/玄甲傀儡：霸气厚重双层气浪猛砸弧
        const r = a.radius * (0.85 + progress * 0.35);
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.55, Math.PI * 0.48);
        ctx.strokeStyle = '#1c0e08';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.52, Math.PI * 0.45);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-4, 0, r - 3, -Math.PI * 0.36, Math.PI * 0.3);
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        // 青云剑修/护法：凌厉双层交叉月牙剑气
        const r = a.radius * (0.88 + progress * 0.28);
        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.52, Math.PI * 0.46);
        ctx.strokeStyle = '#0d191a';
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-4, 0, r, -Math.PI * 0.50, Math.PI * 0.44);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 4.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-4, 0, r + 3, -Math.PI * 0.34, Math.PI * 0.28);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawProjectiles(ctx, projectiles) {
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];

      // 发光动态拖尾光带
      if (p.trail && p.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let t = 1; t < p.trail.length; t++) {
          const ratio = t / p.trail.length;
          ctx.globalAlpha = ratio * 0.55;
          ctx.strokeStyle = p.kind === 'thunder_orb' ? '#d6bcfa' : (p.kind === 'frost' ? '#90cdf4' : (p.kind === 'fox_fire' ? '#f6ad55' : '#fef08a'));
          ctx.lineWidth = (p.kind === 'thunder_orb' ? 7 : 3.5) * ratio;
          ctx.beginPath();
          ctx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'arrow') {
        ctx.rotate(p.angle || 0);
        ctx.strokeStyle = '#17110e';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(10, 0); ctx.stroke();
        // 发光灵羽箭尾与锋利箭头
        ctx.fillStyle = '#81e6d9';
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-16, -4); ctx.lineTo(-8, 0); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(6, -4); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
      } else if (p.kind === 'thunder_orb') {
        ctx.rotate(p.spin || 0);
        // 紫霄雷球 + 外圈跳动电弧
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#9f7aea';
        ctx.fill();
        ctx.strokeStyle = '#1d0d36';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = '#faf5ff';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath(); ctx.moveTo(7, -3); ctx.lineTo(12, 0); ctx.lineTo(8, 4); ctx.stroke();
        }
      } else if (p.kind === 'frost') {
        ctx.rotate(p.angle || 0);
        ctx.fillStyle = '#90cdf4';
        ctx.strokeStyle = '#142640';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(11, 0); ctx.lineTo(0, -5); ctx.lineTo(-9, 0); ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = p.kind === 'venom' ? '#68d391' : (p.kind === 'fox_fire' ? '#f6ad55' : '#fc8181');
        ctx.fill();
        ctx.strokeStyle = '#17110e';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-1.5, -1.5, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fffbeb';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawDustPuffs(ctx, puffs) {
    for (let i = 0; i < puffs.length; i++) {
      const d = puffs[i];
      const alpha = Math.max(0, (d.life / d.maxLife) * 0.56);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = '#e8e2d5';
      ctx.fill();
      ctx.restore();
    }
  }

  _drawArenaEffects(ctx, effects) {
    for (let i = 0; i < effects.length; i++) {
      const ef = effects[i];
      const alpha = Math.max(0, ef.life / ef.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (ef.type === 'shockwave') {
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, ef.radius, ef.radius * 0.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = ef.color || '#fbd38d';
        ctx.lineWidth = 3.4;
        ctx.stroke();
      } else if (ef.type === 'muzzle') {
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.radius, 0, Math.PI * 2);
        ctx.strokeStyle = ef.color || '#fef08a';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (ef.type === 'lightning') {
        // 主干 + 分叉九霄紫金落雷柱
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1b0d30';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(ef.x - 8, GROUND_TOP - 28);
        ctx.lineTo(ef.x + 10, ef.y - 52);
        ctx.lineTo(ef.x - 7, ef.y - 26);
        ctx.lineTo(ef.x + 3, ef.y);
        ctx.stroke();

        ctx.strokeStyle = ef.color || '#d6bcfa';
        ctx.lineWidth = 4.2;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (ef.type === 'sword_wave') {
        // 青云剑修·御剑穿心：高速横贯全场的青金月牙巨型穿透剑气
        const progress = 1 - alpha;
        const curX = ef.x + (ef.endX - ef.x) * Math.min(1, progress * 1.15);
        const grad = ctx.createLinearGradient(ef.x, ef.y, curX, ef.y);
        grad.addColorStop(0, 'rgba(94, 234, 212, 0)');
        grad.addColorStop(0.7, 'rgba(94, 234, 212, 0.55)');
        grad.addColorStop(1, '#ffffff');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 14 * alpha + 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(curX, ef.y);
        ctx.stroke();
        // 月牙剑气锋刃
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(curX - 10, ef.y, 26, -Math.PI * 0.44, Math.PI * 0.44);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else if (ef.type === 'chain_lightning' && ef.points && ef.points.length >= 2) {
        // 紫霄雷修·九霄链雷：多目标锯齿紫色闪电链
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let k = 0; k < ef.points.length - 1; k++) {
          const p0 = ef.points[k];
          const p1 = ef.points[k + 1];
          const mx = (p0.x + p1.x) / 2;
          const my = (p0.y + p1.y) / 2 - 14;
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(mx - 6, my);
          ctx.lineTo(mx + 6, my + 12);
          ctx.lineTo(p1.x, p1.y);
        }
        ctx.strokeStyle = '#44337a';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = '#d6bcfa';
        ctx.lineWidth = 3.6;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 每个命中点闪光电环
        for (let k = 1; k < ef.points.length; k++) {
          ctx.beginPath();
          ctx.arc(ef.points[k].x, ef.points[k].y, 12 * alpha + 4, 0, Math.PI * 2);
          ctx.strokeStyle = '#e9d8fd';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      } else if (ef.type === 'lotus_heal') {
        // 金丹真传·青莲护脉：地面八瓣翠金莲花法阵
        const r = ef.radius + (ef.maxRadius - ef.radius) * (1 - alpha);
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.scale(1, 0.48);
        ctx.strokeStyle = '#68d391';
        ctx.fillStyle = 'rgba(104, 211, 145, 0.16)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let p = 0; p < 8; p++) {
          const ang = (p * Math.PI) / 4 + (1 - alpha) * 0.8;
          ctx.beginPath();
          ctx.ellipse(Math.cos(ang) * r * 0.52, Math.sin(ang) * r * 0.52, r * 0.34, r * 0.14, ang, 0, Math.PI * 2);
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawDamageTexts(ctx, texts) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = t.isBig ? '900 18px sans-serif' : '900 13px sans-serif';
      ctx.lineWidth = t.isBig ? 4.2 : 3.2;
      ctx.strokeStyle = '#18100d';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color || '#ffffff';
      ctx.fillText(t.text, t.x, t.y);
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
