/**
 * 国风仙侠成品级 Canvas 2D 渲染器
 * 逻辑坐标系：360 x 560（上方石板演武战场 0~220 + 下方八卦实体聚灵台 224~558）
 */

const {
  LOGICAL_WIDTH,
  LOGICAL_HEIGHT,
  BOARD_TOP,
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  CUP_TOP,
  CUP_COUNT
} = require('./physics');
const { ARENA_LEFT, ARENA_RIGHT, ARENA_TOP, ARENA_BOTTOM } = require('./battle');
const { SPECIAL_PINS } = require('../data/pins');
const spriteStore = require('./sprites');

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawOutlinedText(ctx, text, x, y, fill, stroke = '#140b08', lineWidth = 3) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

class GameRenderer {
  constructor() {
    this.time = 0;
  }

  render(ctx, canvasWidth, canvasHeight, state) {
    this.time += 1 / 60;
    const scaleX = canvasWidth / LOGICAL_WIDTH;
    const scaleY = canvasHeight / LOGICAL_HEIGHT;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    // 整屏暗暖木底色（贴合国风卡通游戏面板）
    ctx.fillStyle = '#1d1210';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this._drawArenaSection(ctx, state);
    this._drawPegBoardSection(ctx, state);

    ctx.restore();
  }

  _drawArenaSection(ctx, state) {
    const { battle, phase, timeLeft } = state;
    const ax = 6;
    const ay = 4;
    const aw = LOGICAL_WIDTH - 12;
    const ah = BOARD_TOP - 10;

    ctx.save();
    // 战场圆角裁切区
    drawRoundRect(ctx, ax, ay, aw, ah, 12);
    ctx.save();
    ctx.clip();

    const arenaBg = spriteStore.getUiAsset('arena_bg');
    if (arenaBg) {
      ctx.drawImage(arenaBg, ax, ay, aw, ah);
      // 顶部极轻暗角保证血条文字清晰，下方石板保持明亮通透
      const topShade = ctx.createLinearGradient(0, ay, 0, ay + 64);
      topShade.addColorStop(0, 'rgba(18, 12, 10, 0.56)');
      topShade.addColorStop(1, 'rgba(18, 12, 10, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(ax, ay, aw, 64);
    } else {
      // 未加载背景图时的透视暖石板兜底
      const bgGrad = ctx.createLinearGradient(0, ay, 0, ay + ah);
      bgGrad.addColorStop(0, '#3a4b4f');
      bgGrad.addColorStop(0.32, '#8b8374');
      bgGrad.addColorStop(1, '#70685b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(ax, ay, aw, ah);
      ctx.strokeStyle = 'rgba(28, 22, 18, 0.32)';
      ctx.lineWidth = 1.2;
      for (let y = ay + 66; y < ay + ah; y += 26) {
        ctx.beginPath();
        ctx.moveTo(ax, y);
        ctx.lineTo(ax + aw, y);
        ctx.stroke();
      }
    }

    // 战场 Buff 光效
    if (battle.shieldBuffTimer > 0) {
      ctx.strokeStyle = 'rgba(99, 179, 237, 0.72)';
      ctx.lineWidth = 4;
      drawRoundRect(ctx, ax + 3, ay + 3, aw - 6, ah - 6, 10);
      ctx.stroke();
    }
    if (battle.dodgeInvulnTimer > 0) {
      ctx.fillStyle = 'rgba(104, 211, 145, 0.18)';
      ctx.fillRect(ax, ay, aw, ah);
    }

    // 奔跑脚下尘烟团
    if (battle.dusts && battle.dusts.length > 0) {
      for (let i = 0; i < battle.dusts.length; i++) {
        const du = battle.dusts[i];
        const alpha = Math.max(0, (du.life / du.maxLife) * 0.65);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#e7dfd0';
        ctx.beginPath();
        ctx.arc(du.x, du.y, du.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Boss 红色预警阵圈（点击触发全军御风闪避）
    if (battle.bossWarning) {
      const w = battle.bossWarning;
      const pct = Math.max(0, w.timer / w.maxTimer);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(229, 62, 62, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius * (1 - pct), 0, Math.PI * 2);
      ctx.strokeStyle = '#fff5f5';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      drawOutlinedText(ctx, '点此闪避!', w.x, w.y + 4, '#fff5f5', '#4a0c0c', 3);
      ctx.restore();
    }

    // 按 Y 轴深度排序渲染全部人物与妖兽
    const allUnits = battle.allyUnits.concat(battle.enemyUnits).sort((a, b) => a.y - b.y);
    for (let i = 0; i < allUnits.length; i++) {
      this._drawUnit(ctx, allUnits[i]);
    }

    // 远程灵箭/法球抛射物
    for (let i = 0; i < battle.projectiles.length; i++) {
      this._drawProjectile(ctx, battle.projectiles[i]);
    }

    // 打击特效与技能横幅
    for (let i = 0; i < battle.effects.length; i++) {
      const ef = battle.effects[i];
      const alpha = Math.max(0, ef.life / ef.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (ef.type === 'ring') {
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.radius * (1.15 - alpha * 0.35), 0, Math.PI * 2);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3.2;
        ctx.stroke();
      } else if (ef.type === 'slash') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.radius, -0.9, 0.9);
        ctx.stroke();
      } else if (ef.type === 'lightning') {
        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(ef.x - 8, 28);
        ctx.lineTo(ef.x + 6, ef.y * 0.55);
        ctx.lineTo(ef.x - 4, ef.y * 0.78);
        ctx.lineTo(ef.x, ef.y);
        ctx.stroke();
      } else if (ef.type === 'banner') {
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        drawOutlinedText(ctx, ef.text, ef.x, ef.y - (1 - alpha) * 16, ef.color, '#160b07', 4);
      }
      ctx.restore();
    }

    // 粗黑描边大号立体伤害飘字
    for (let i = 0; i < battle.damageTexts.length; i++) {
      const d = battle.damageTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life * 2.2);
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      const val = String(d.text).replace('-', '');
      drawOutlinedText(ctx, val, d.x, d.y, d.color === '#fc8181' ? '#ff7b7b' : '#ffe082', '#1a0d08', 3.2);
      ctx.restore();
    }

    // 顶部双血条拔河 HUD + Boss 专属独立大红血条
    this._drawArenaTopHud(ctx, battle, phase, timeLeft);

    // 布阵期战场提示条（避开下方牌楼皇冠）
    if (phase === 'PREPARE') {
      ctx.fillStyle = 'rgba(20, 12, 10, 0.72)';
      drawRoundRect(ctx, 76, ay + ah - 48, 208, 22, 11);
      ctx.fill();
      ctx.strokeStyle = '#f6ad55';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('在下方聚灵盘放好符箓后点击开启聚灵', 180, ay + ah - 33);
    }

    ctx.restore(); // end clip

    // 战场厚重粗黑 + 暗金双层游戏边框
    drawRoundRect(ctx, ax, ay, aw, ah, 12);
    ctx.strokeStyle = '#5c3b2e';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    drawRoundRect(ctx, ax, ay, aw, ah, 12);
    ctx.strokeStyle = '#0e0705';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
  }

  _drawArenaTopHud(ctx, battle, phase, timeLeft) {
    const metrics = battle.getArmyHpMetrics();
    const sec = Math.max(0, timeLeft != null ? timeLeft : 45);
    const timeText = `0:${String(sec).padStart(2, '0')}`;

    const barY = 10;
    const barH = 16;
    const leftX = 14;
    const leftW = 128;
    const rightX = LOGICAL_WIDTH - 14 - 128;
    const rightW = 128;

    // 左侧：我军青玉血条
    drawRoundRect(ctx, leftX, barY, leftW, barH, 8);
    ctx.fillStyle = '#1b110f';
    ctx.fill();
    if (metrics.allyPct > 0) {
      drawRoundRect(ctx, leftX + 1.5, barY + 1.5, Math.max(8, (leftW - 3) * (metrics.allyPct / 100)), barH - 3, 6.5);
      const allyGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      allyGrad.addColorStop(0, '#5eead4');
      allyGrad.addColorStop(1, '#2c9c95');
      ctx.fillStyle = allyGrad;
      ctx.fill();
    }
    drawRoundRect(ctx, leftX, barY, leftW, barH, 8);
    ctx.strokeStyle = '#0c0705';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '900 10px sans-serif';
    ctx.textAlign = 'center';
    drawOutlinedText(
      ctx,
      battle.allyUnits.length > 0 ? `我军 ${metrics.allyPct}%` : `我军 0`,
      leftX + leftW / 2,
      barY + 11.5,
      '#ffffff',
      '#0b1d1b',
      2.6
    );

    // 右侧：妖军朱砂红血条
    drawRoundRect(ctx, rightX, barY, rightW, barH, 8);
    ctx.fillStyle = '#1b110f';
    ctx.fill();
    if (metrics.enemyPct > 0) {
      const ew = Math.max(8, (rightW - 3) * (metrics.enemyPct / 100));
      drawRoundRect(ctx, rightX + 1.5, barY + 1.5, ew, barH - 3, 6.5);
      const enemyGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      enemyGrad.addColorStop(0, '#fc8181');
      enemyGrad.addColorStop(1, '#c53030');
      ctx.fillStyle = enemyGrad;
      ctx.fill();
    }
    drawRoundRect(ctx, rightX, barY, rightW, barH, 8);
    ctx.strokeStyle = '#0c0705';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawOutlinedText(ctx, `妖军 ${metrics.enemyPct}%`, rightX + rightW / 2, barY + 11.5, '#ffffff', '#2d0909', 2.6);

    // 中央倒计时铭牌
    drawRoundRect(ctx, 148, barY - 2, 64, barH + 4, 10);
    ctx.fillStyle = '#241410';
    ctx.fill();
    ctx.strokeStyle = '#f6ad55';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '900 12px sans-serif';
    drawOutlinedText(ctx, timeText, 180, barY + 12.5, '#fefcbf', '#120806', 2.8);

    // 左上角累计输出金数字（像原版左上角 307）
    if (battle.totalDamageDealt > 0 || phase === 'FIGHTING') {
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'left';
      drawOutlinedText(ctx, `${Math.round(battle.totalDamageDealt)}`, 16, 44, '#fde047', '#1a0e08', 3.2);
    }

    // Boss 专属独立大红血条
    if (metrics.boss) {
      const boss = metrics.boss;
      const bPct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      const bx = 92;
      const by = 32;
      const bw = 200;
      const bh = 13;

      drawRoundRect(ctx, bx, by, bw, bh, 6.5);
      ctx.fillStyle = '#220c0c';
      ctx.fill();
      if (bPct > 0) {
        drawRoundRect(ctx, bx + 1.5, by + 1.5, Math.max(6, (bw - 3) * (bPct / 100)), bh - 3, 5);
        const bg = ctx.createLinearGradient(0, by, 0, by + bh);
        bg.addColorStop(0, '#ff6b6b');
        bg.addColorStop(1, '#c53030');
        ctx.fillStyle = bg;
        ctx.fill();
      }
      drawRoundRect(ctx, bx, by, bw, bh, 6.5);
      ctx.strokeStyle = '#0e0705';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 左侧妖王红章图标
      ctx.beginPath();
      ctx.arc(bx, by + bh / 2, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#f7efe1';
      ctx.fill();
      ctx.strokeStyle = '#0e0705';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by + bh / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#e53e3e';
      ctx.fill();

      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      drawOutlinedText(ctx, `${boss.name} ${bPct}%`, bx + bw / 2, by + 23, '#fff5f5', '#210808', 2.8);
    }
  }

  _drawProjectile(ctx, p) {
    ctx.save();
    const angle = Math.atan2(p.ty - p.y, p.tx - p.x);
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    if (p.splashRadius > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = '#120806';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#120806';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(7.5, 0);
      ctx.lineTo(2, -2.8);
      ctx.lineTo(2, 2.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawUnit(ctx, u) {
    ctx.save();
    const state = u.animState || 'idle';
    const isMoving = state === 'move';
    const isAttacking = state === 'attack';
    const phaseSeed = (u.uid || 0) * 1.7;
    const walkPhase = this.time * 10.5 + phaseSeed;
    const breathPhase = this.time * 3.8 + phaseSeed;

    const bob = isMoving ? Math.abs(Math.sin(walkPhase)) * (u.isBoss ? 2.6 : 2.1) : 0;
    const legSwing = isMoving ? Math.sin(walkPhase) * (u.isBoss ? 3.5 : 2.5) : 0;
    const atkSwing = isAttacking && u.attackTimer < 0.22
      ? Math.sin(((0.22 - u.attackTimer) / 0.22) * Math.PI)
      : 0;
    const scale = u.isBoss ? 1.55 : (u.isEliteMerged ? 1.18 : 1.0);
    const isFlash = u.hitFlash > 0.2;
    const spriteImg = spriteStore.getSprite(u.id);

    if (spriteImg) {
      const drawSize = u.isBoss ? 76 : (u.isEliteMerged ? 52 : 44);
      const footY = u.y + (u.isBoss ? 18 : 11);

      // 清晰脚底暗影（在石板地上立体感极强）
      ctx.fillStyle = 'rgba(18, 12, 8, 0.44)';
      ctx.beginPath();
      ctx.ellipse(u.x, footY, drawSize * 0.29, drawSize * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // 精锐 / Boss 脚底旋转法阵
      if (u.isBoss || u.isEliteMerged) {
        ctx.strokeStyle = u.isBoss ? 'rgba(229, 62, 62, 0.9)' : 'rgba(246, 173, 85, 0.95)';
        ctx.lineWidth = u.isBoss ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, drawSize * 0.37, drawSize * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const dir = u.side === 'ally' ? 1 : -1;
      const runTilt = isMoving ? (0.05 * dir + Math.sin(walkPhase) * 0.045) : 0;
      const tilt = runTilt + atkSwing * 0.22 * dir;
      const stretchY = isMoving
        ? 1 + Math.sin(walkPhase * 2) * 0.032
        : 1 + Math.sin(breathPhase) * 0.025 + atkSwing * 0.055;
      const squashX = 1 / stretchY;
      const lungeX = atkSwing * (u.isBoss ? 6.5 : 4.5) * dir;

      ctx.save();
      ctx.translate(u.x + lungeX, footY - bob);
      ctx.rotate(tilt);
      ctx.scale(squashX, stretchY);
      if (isFlash) ctx.globalAlpha = 0.72;
      ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 3, drawSize, drawSize);
      if (isFlash) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.48;
        ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 3, drawSize, drawSize);
      }
      ctx.restore();

      // 非 Boss 单位头顶紧凑血条（Boss 用顶部专属大红血条）
      if (!u.isBoss) {
        const barW = 24;
        const barH = 3.5;
        const bx = u.x - barW / 2;
        const by = footY - drawSize - 1;
        const ratio = Math.max(0, u.hp / u.maxHp);
        ctx.fillStyle = '#140b08';
        ctx.fillRect(bx - 0.8, by - 0.8, barW + 1.6, barH + 1.6);
        ctx.fillStyle = u.side === 'ally' ? '#48bb78' : '#f56565';
        ctx.fillRect(bx, by, barW * ratio, barH);
      }

      ctx.restore();
      return;
    }

    // 中后期次要小怪兜底矢量造型（带清晰描边，融入石板地面）
    ctx.fillStyle = 'rgba(18, 12, 8, 0.42)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 9 * scale, 8.5 * scale, 3.6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(u.x, u.y - bob);
    ctx.scale(scale, scale);
    this._drawFallbackMonster(ctx, u, legSwing, atkSwing, isFlash);
    ctx.restore();

    if (!u.isBoss) {
      const barW = 22 * scale;
      const barH = 3.2;
      const bx = u.x - barW / 2;
      const by = u.y - 18 * scale;
      const ratio = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = '#140b08';
      ctx.fillRect(bx - 0.8, by - 0.8, barW + 1.6, barH + 1.6);
      ctx.fillStyle = u.side === 'ally' ? '#48bb78' : '#f56565';
      ctx.fillRect(bx, by, barW * ratio, barH);
    }

    ctx.restore();
  }

  _drawFallbackMonster(ctx, u, legSwing, atkSwing, isFlash) {
    const id = u.id;
    const fillMain = isFlash ? '#ffffff' : u.color;
    if (id === 'spider') {
      ctx.strokeStyle = '#142419';
      ctx.lineWidth = 1.8;
      for (let s = -1; s <= 1; s++) {
        const lift = Math.sin(this.time * 14 + s * 2) * 1.8;
        ctx.beginPath();
        ctx.moveTo(-2, s * 2);
        ctx.lineTo(-9.5, s * 4 + lift);
        ctx.moveTo(2, s * 2);
        ctx.lineTo(9.5, s * 4 - lift);
        ctx.stroke();
      }
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.ellipse(2, 0, 6.5, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#140b08';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#1a202c';
      ctx.beginPath();
      ctx.arc(-4.2, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#68d391';
      ctx.fillRect(-6.8, -1.6, 1.4, 1.4);
      ctx.fillRect(-6.8, 0.4, 1.4, 1.4);
      return;
    }
    if (id === 'wraith') {
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.arc(0, -6.5, 5.6, Math.PI, 0);
      ctx.lineTo(6.8, 6.5);
      ctx.lineTo(2.2, 3.2);
      ctx.lineTo(0, 6.8);
      ctx.lineTo(-2.4, 3.2);
      ctx.lineTo(-6.8, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#140b08';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#81e6d9';
      ctx.fillRect(-3.4, -6.8, 1.8, 1.8);
      ctx.fillRect(-0.4, -6.8, 1.8, 1.8);
      return;
    }
    if (id === 'rock' || id === 'ice_golem') {
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.lineTo(-3, -12);
      ctx.lineTo(4.5, -11.5);
      ctx.lineTo(8.5, -5);
      ctx.lineTo(7, 7);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#140b08';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = id === 'ice_golem' ? '#ebf8ff' : '#fc8181';
      ctx.fillRect(-4.8, -6.5, 2.3, 2);
      ctx.fillRect(-1.2, -6.5, 2.3, 2);
      return;
    }
    ctx.strokeStyle = '#140b08';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, 4);
    ctx.lineTo(-2.5 + legSwing * 0.6, 8.8);
    ctx.moveTo(2.5, 4);
    ctx.lineTo(2.5 - legSwing * 0.6, 8.8);
    ctx.stroke();
    ctx.fillStyle = fillMain;
    drawRoundRect(ctx, -6, -3.5, 12, 9.2, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#140b08';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -8.2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fefcbf';
    ctx.fillRect(-3.2, -9, 1.8, 1.6);
    ctx.fillRect(-0.5, -9, 1.8, 1.6);
    ctx.strokeStyle = '#fbd38d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(-9.5 - atkSwing * 3, -9);
    ctx.stroke();
  }

  /**
   * 下方八卦实体聚灵台（翠玉丝绒台面 + 象牙金粗黑双框 + 鎏金牌楼顶饰 + 玉盾钉 + 亮底黑框杯口 + 落珠进度条）
   */
  _drawPegBoardSection(ctx, state) {
    const { physics, selectedHandSlotIndex, phase, roundBallTotal } = state;
    const bx = 6;
    const by = BOARD_TOP;
    const bw = LOGICAL_WIDTH - 12;
    const bh = LOGICAL_HEIGHT - BOARD_TOP - 4;

    ctx.save();
    // 翠玉丝绒台面背景（高质感深绿玉色）
    drawRoundRect(ctx, bx, by, bw, bh, 12);
    const feltGrad = ctx.createRadialGradient(LOGICAL_WIDTH / 2, by + bh * 0.45, 24, LOGICAL_WIDTH / 2, by + bh * 0.5, 220);
    feltGrad.addColorStop(0, '#124c48');
    feltGrad.addColorStop(0.65, '#0b3636');
    feltGrad.addColorStop(1, '#072426');
    ctx.fillStyle = feltGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 台面八卦暗金底纹
    const cx = LOGICAL_WIDTH / 2;
    const cy = by + 166;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.06);
    ctx.strokeStyle = 'rgba(246, 211, 130, 0.09)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 68, Math.sin(a) * 68);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.restore();

    // 强风流线动画
    if (physics.hazard && physics.hazard.type === 'wind') {
      const dir = (physics.hazard.strength || 60) >= 0 ? 1 : -1;
      ctx.save();
      ctx.strokeStyle = 'rgba(129, 230, 217, 0.2)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const y = by + 72 + i * 38;
        const offset = ((this.time * 95 * dir + i * 70) % LOGICAL_WIDTH + LOGICAL_WIDTH) % LOGICAL_WIDTH;
        ctx.beginPath();
        ctx.moveTo(offset - 26 * dir, y);
        ctx.lineTo(offset + 26 * dir, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 噬灵黑洞漩涡
    if (physics.vortexPos) {
      const v = physics.vortexPos;
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.rotate(physics.vortexAngle);
      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, v.pullRadius * 0.6);
      grad.addColorStop(0, '#090212');
      grad.addColorStop(0.45, 'rgba(128, 90, 213, 0.72)');
      grad.addColorStop(1, 'rgba(128, 90, 213, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, v.pullRadius * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e9d8fd';
      ctx.lineWidth = 2.2;
      for (let arm = 0; arm < 3; arm++) {
        const baseA = (Math.PI * 2 * arm) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius, baseA, baseA + 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 顶部鎏金落珠圆环
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(LOGICAL_WIDTH / 2, by + 44, 11, 4.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#071415';
    ctx.fill();
    ctx.strokeStyle = '#fbd38d';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    // 阵眼钉子（普通阵眼升级为「象牙小玉盾」，符箓升级为「厚重圆章」）
    const canPlace = phase === 'PREPARE' && selectedHandSlotIndex !== null && selectedHandSlotIndex >= 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);

    for (let i = 0; i < physics.pegs.length; i++) {
      const peg = physics.pegs[i];
      if (peg.destroyed) continue;

      ctx.save();
      if (peg.specialPinId) {
        const pinCfg = SPECIAL_PINS[peg.specialPinId];
        // 外发光脉冲
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius + 3.5 + peg.hitFlash * 5, 0, Math.PI * 2);
        ctx.fillStyle = `${pinCfg.color}44`;
        ctx.fill();

        // 粗黑外框 + 亮象牙白中环 + 彩色内核
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius + 1.5, 0, Math.PI * 2);
        ctx.fillStyle = '#f8f2e4';
        ctx.fill();
        ctx.strokeStyle = '#120b08';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius - 1.5, 0, Math.PI * 2);
        ctx.fillStyle = pinCfg.color;
        ctx.fill();

        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawOutlinedText(ctx, pinCfg.shortName, peg.x, peg.y + 0.5, '#ffffff', '#140b08', 2.2);
      } else {
        if (canPlace && !peg.locked) {
          ctx.beginPath();
          ctx.arc(peg.x, peg.y, peg.radius + 4 + pulse * 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 211, 141, ${0.28 + pulse * 0.3})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // 小玉盾造型（上平下尖 + 粗黑描边）
        const r = peg.radius + peg.hitFlash * 2.2;
        ctx.beginPath();
        ctx.moveTo(peg.x - r * 0.85, peg.y - r * 0.72);
        ctx.lineTo(peg.x + r * 0.85, peg.y - r * 0.72);
        ctx.lineTo(peg.x + r * 0.85, peg.y + r * 0.15);
        ctx.quadraticCurveTo(peg.x + r * 0.65, peg.y + r * 0.85, peg.x, peg.y + r * 1.08);
        ctx.quadraticCurveTo(peg.x - r * 0.65, peg.y + r * 0.85, peg.x - r * 0.85, peg.y + r * 0.15);
        ctx.closePath();

        ctx.fillStyle = peg.locked
          ? '#fbd38d'
          : (peg.hitFlash > 0.15 ? '#ffffff' : '#f3ece0');
        ctx.fill();
        ctx.strokeStyle = '#0c1f20';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 底部 7 个高对比亮玉/鎏金黑框灵泉杯口
    const cupWidth = (BOARD_RIGHT - BOARD_LEFT) / CUP_COUNT;
    for (let c = 0; c < CUP_COUNT; c++) {
      const cx0 = BOARD_LEFT + c * cupWidth;
      const mult = physics.cups[c];
      const isHigh = mult >= 10;
      const isMid = mult >= 4 && mult < 10;
      const flash = physics.cupFlash[c];
      const frozen = physics.cupFrozen[c];

      ctx.save();
      // 暗底槽
      drawRoundRect(ctx, cx0 + 1.5, CUP_TOP, cupWidth - 3, BOARD_BOTTOM - CUP_TOP - 2, 6);
      ctx.fillStyle = '#071618';
      ctx.fill();

      // 高对比内牌
      drawRoundRect(ctx, cx0 + 3, CUP_TOP + 3, cupWidth - 6, BOARD_BOTTOM - CUP_TOP - 8, 5);
      if (frozen) {
        ctx.fillStyle = '#90cdf4';
      } else if (isHigh) {
        ctx.fillStyle = flash > 0.15 ? '#fffbeb' : '#f6ad55';
      } else if (isMid) {
        ctx.fillStyle = flash > 0.15 ? '#ffffff' : '#e6f4f1';
      } else {
        ctx.fillStyle = flash > 0.15 ? '#f1f5f9' : '#cbd5e0';
      }
      ctx.fill();
      ctx.strokeStyle = '#0e0705';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 进杯冲天光柱
      if (flash > 0.05) {
        const beamGrad = ctx.createLinearGradient(0, CUP_TOP - 60, 0, CUP_TOP + 8);
        beamGrad.addColorStop(0, 'rgba(251, 211, 141, 0)');
        beamGrad.addColorStop(1, isHigh ? `rgba(251, 211, 141, ${flash * 0.65})` : `rgba(94, 234, 212, ${flash * 0.5})`);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx0 + 3, CUP_TOP - 60, cupWidth - 6, 68);
      }

      ctx.fillStyle = '#140b08';
      ctx.font = `900 ${isHigh ? 13 : 12}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${mult}×`, cx0 + cupWidth / 2, CUP_TOP + (frozen ? 17 : 21));
      if (frozen) {
        ctx.font = 'bold 8.5px sans-serif';
        ctx.fillStyle = '#1a365d';
        ctx.fillText('冰封', cx0 + cupWidth / 2, CUP_TOP + 31);
      }
      ctx.restore();
    }

    // 灵珠与拖尾（带粗黑描边更清晰）
    for (let i = 0; i < physics.balls.length; i++) {
      const b = physics.balls[i];
      ctx.save();
      for (let t = 0; t < b.trail.length; t++) {
        const pt = b.trail[t];
        const ratio = (t + 1) / b.trail.length;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.radius * ratio * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = `${b.color}${Math.floor(ratio * 100).toString(16).padStart(2, '0')}`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.strokeStyle = b.atkMul > 1.1 ? '#fde047' : b.hpMul > 1.1 ? '#90cdf4' : '#120806';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 8.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawOutlinedText(ctx, b.label, b.x, b.y + 0.5, '#ffffff', '#120806', 2);
      ctx.restore();
    }

    // 碰撞粒子
    for (let i = 0; i < physics.particles.length; i++) {
      const p = physics.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 钉板飘字（粗描边）
    for (let i = 0; i < physics.floatingTexts.length; i++) {
      const ft = physics.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.6);
      ctx.font = '900 11.5px sans-serif';
      ctx.textAlign = 'center';
      drawOutlinedText(ctx, ft.text, ft.x, ft.y, ft.color, '#120806', 2.8);
      ctx.restore();
    }

    // 最底部鎏金落珠进度条（灵珠 8 / 8）
    const pBarX = BOARD_LEFT;
    const pBarY = BOARD_BOTTOM + 2;
    const pBarW = BOARD_RIGHT - BOARD_LEFT;
    const pBarH = 14;
    const totalB = physics.totalBallsCount || roundBallTotal || 8;
    const doneB = phase === 'PREPARE' ? 0 : (phase === 'FIGHTING' ? totalB : physics.droppedBallsCount);
    const pctB = totalB > 0 ? Math.min(1, doneB / totalB) : 0;

    drawRoundRect(ctx, pBarX, pBarY, pBarW, pBarH, 7);
    ctx.fillStyle = '#1b110d';
    ctx.fill();
    if (pctB > 0) {
      drawRoundRect(ctx, pBarX + 1.5, pBarY + 1.5, Math.max(8, (pBarW - 3) * pctB), pBarH - 3, 5.5);
      const pg = ctx.createLinearGradient(0, pBarY, 0, pBarY + pBarH);
      pg.addColorStop(0, '#fde047');
      pg.addColorStop(1, '#d69e2e');
      ctx.fillStyle = pg;
      ctx.fill();
    }
    drawRoundRect(ctx, pBarX, pBarY, pBarW, pBarH, 7);
    ctx.strokeStyle = '#0c0705';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '900 9.5px sans-serif';
    ctx.textAlign = 'center';
    drawOutlinedText(ctx, `灵珠 ${doneB} / ${totalB}`, LOGICAL_WIDTH / 2, pBarY + 10.5, '#fffbeb', '#160c07', 2.4);

    // 盘面干扰词条徽章（贴左侧不挡牌楼）
    if (physics.hazard && physics.hazard.label) {
      ctx.fillStyle = 'rgba(30, 16, 48, 0.82)';
      drawRoundRect(ctx, 14, by + 34, 108, 18, 9);
      ctx.fill();
      ctx.strokeStyle = '#d6bcfa';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f3e8ff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`✦ ${physics.hazard.label}`, 20, by + 46);
    }

    ctx.restore(); // end felt clip

    // 实体象牙金 + 粗黑双层外台框
    drawRoundRect(ctx, bx, by, bw, bh, 12);
    ctx.strokeStyle = '#efe3c8';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawRoundRect(ctx, bx, by, bw, bh, 12);
    ctx.strokeStyle = '#120a07';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 顶部正中压入高清透明底「八卦聚灵台鎏金牌楼」头图（跨在台框顶边，立体感爆棚！）
    const headerImg = spriteStore.getUiAsset('board_header');
    if (headerImg) {
      const hw = 142;
      const hh = Math.round(hw * (173 / 380));
      ctx.drawImage(headerImg, (LOGICAL_WIDTH - hw) / 2, by - 26, hw, hh);
    }

    ctx.restore();
  }
}

module.exports = {
  GameRenderer
};
