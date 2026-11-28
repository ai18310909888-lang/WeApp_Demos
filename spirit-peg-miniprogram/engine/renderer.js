/**
 * 国风修仙 Canvas 2D 矢量渲染器（纯绘制，零外部素材侵权风险）
 * 统一绘制在 360 x 540 逻辑坐标系下，自动适配任意屏幕分辨率与 DPR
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

    this._drawBackdrop(ctx);
    this._drawArena(ctx, state.battle, state.phase);
    this._drawBoardDivider(ctx, state.physics, state.phase);
    this._drawPegBoard(ctx, state.physics, state.selectedHandSlotIndex, state.phase);

    ctx.restore();
  }

  _drawBackdrop(ctx) {
    // 顶部战场夜色远山渐变
    const skyGrad = ctx.createLinearGradient(0, 0, 0, BOARD_TOP);
    skyGrad.addColorStop(0, '#0a1826');
    skyGrad.addColorStop(0.65, '#132a3e');
    skyGrad.addColorStop(1, '#1a364a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, BOARD_TOP);

    // 远山剪影
    ctx.fillStyle = 'rgba(10, 24, 38, 0.58)';
    ctx.beginPath();
    ctx.moveTo(0, BOARD_TOP);
    ctx.lineTo(0, 125);
    ctx.quadraticCurveTo(55, 78, 120, 118);
    ctx.quadraticCurveTo(188, 66, 255, 112);
    ctx.quadraticCurveTo(312, 82, LOGICAL_WIDTH, 118);
    ctx.lineTo(LOGICAL_WIDTH, BOARD_TOP);
    ctx.closePath();
    ctx.fill();

    // 战场地面
    ctx.fillStyle = 'rgba(13, 30, 44, 0.92)';
    ctx.fillRect(0, ARENA_TOP + 12, LOGICAL_WIDTH, BOARD_TOP - (ARENA_TOP + 12));

    // 地面阵纹线
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.08)';
    ctx.lineWidth = 1;
    for (let y = ARENA_TOP + 34; y < BOARD_TOP - 8; y += 30) {
      ctx.beginPath();
      ctx.moveTo(ARENA_LEFT, y);
      ctx.lineTo(ARENA_RIGHT, y);
      ctx.stroke();
    }

    // 下方八卦聚灵盘底色
    const boardGrad = ctx.createLinearGradient(0, BOARD_TOP, 0, LOGICAL_HEIGHT);
    boardGrad.addColorStop(0, '#0c1a27');
    boardGrad.addColorStop(0.55, '#102436');
    boardGrad.addColorStop(1, '#08131d');
    ctx.fillStyle = boardGrad;
    ctx.fillRect(0, BOARD_TOP, LOGICAL_WIDTH, LOGICAL_HEIGHT - BOARD_TOP);

    // 八卦太极暗纹圆环
    const cx = LOGICAL_WIDTH / 2;
    const cy = (BOARD_TOP + CUP_TOP) / 2 + 8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.08);
    ctx.strokeStyle = 'rgba(246, 173, 85, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    // 八角方位线
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 74, Math.sin(a) * 74);
      ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 112);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawArena(ctx, battle, phase) {
    ctx.save();
    // 左侧宗门青瓦牌坊（我方护山大阵）
    this._drawSectGate(ctx, 2, ARENA_TOP + 22);

    // 护山大阵血条
    const hpRatio = Math.max(0, battle.baseHp / battle.baseMaxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(6, ARENA_TOP + 6, 66, 7);
    ctx.fillStyle = hpRatio > 0.35 ? '#5eead4' : '#fc8181';
    ctx.fillRect(6, ARENA_TOP + 6, 66 * hpRatio, 7);
    ctx.fillStyle = '#cbd5e0';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`山门 ${Math.ceil(battle.baseHp)}`, 6, ARENA_TOP + 3);

    // 右侧妖窟骨角魔门
    this._drawDemonGate(ctx, LOGICAL_WIDTH - 24, ARENA_TOP + 22);

    // 战场上方兵力对比计数
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#81e6d9';
    ctx.fillText(`我军 ${battle.allyUnits.length}`, 120, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('VS', 180, 44);
    ctx.fillStyle = '#feb2b2';
    ctx.fillText(`妖军 ${battle.enemyUnits.length}`, 240, 44);

    // 战场全军 Buff 状态光效
    if (battle.shieldBuffTimer > 0) {
      ctx.strokeStyle = 'rgba(99, 179, 237, 0.55)';
      ctx.lineWidth = 2;
      drawRoundRect(ctx, ARENA_LEFT, ARENA_TOP + 8, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP - 8, 10);
      ctx.stroke();
    }
    if (battle.dodgeInvulnTimer > 0) {
      ctx.fillStyle = 'rgba(104, 211, 145, 0.14)';
      ctx.fillRect(ARENA_LEFT, ARENA_TOP + 8, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP - 8);
    }

    // Boss 红色预警阵圈（可点击闪避！）
    if (battle.bossWarning) {
      const w = battle.bossWarning;
      const pct = Math.max(0, w.timer / w.maxTimer);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 101, 101, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#fc8181';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius * (1 - pct), 0, Math.PI * 2);
      ctx.strokeStyle = '#feb2b2';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fff5f5';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('点此闪避!', w.x, w.y + 4);
      ctx.restore();
    }

    // 按 Y 轴深度排序渲染全部人物与妖兽
    const allUnits = battle.allyUnits.concat(battle.enemyUnits).sort((a, b) => a.y - b.y);
    for (let i = 0; i < allUnits.length; i++) {
      this._drawUnit(ctx, allUnits[i]);
    }

    // 远程灵箭/雷球/妖火抛射物
    for (let i = 0; i < battle.projectiles.length; i++) {
      this._drawProjectile(ctx, battle.projectiles[i]);
    }

    // 技能与打击特效
    for (let i = 0; i < battle.effects.length; i++) {
      const ef = battle.effects[i];
      const alpha = Math.max(0, ef.life / ef.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (ef.type === 'ring') {
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.radius * (1.15 - alpha * 0.35), 0, Math.PI * 2);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (ef.type === 'slash') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.radius, -0.9, 0.9);
        ctx.stroke();
      } else if (ef.type === 'lightning') {
        ctx.strokeStyle = '#e9d8fd';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ef.x - 8, 30);
        ctx.lineTo(ef.x + 6, ef.y * 0.55);
        ctx.lineTo(ef.x - 4, ef.y * 0.78);
        ctx.lineTo(ef.x, ef.y);
        ctx.stroke();
      } else if (ef.type === 'banner') {
        ctx.fillStyle = ef.color;
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ef.text, ef.x, ef.y - (1 - alpha) * 18);
      }
      ctx.restore();
    }

    // 伤害飘字
    for (let i = 0; i < battle.damageTexts.length; i++) {
      const d = battle.damageTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life * 2);
      ctx.fillStyle = d.color;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.text, d.x, d.y);
      ctx.restore();
    }

    // 布阵期战场提示
    if (phase === 'PREPARE') {
      ctx.fillStyle = 'rgba(13, 27, 42, 0.62)';
      drawRoundRect(ctx, 84, 152, 192, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#fbd38d';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('下方放置符箓阵眼后点击开启聚灵', 180, 168);
    }

    ctx.restore();
  }

  _drawSectGate(ctx, x, y) {
    ctx.save();
    // 红漆门柱
    ctx.fillStyle = '#742a2a';
    ctx.fillRect(x + 3, y + 18, 5, 76);
    ctx.fillRect(x + 15, y + 18, 5, 76);
    // 发光护山灵幕
    ctx.fillStyle = 'rgba(94, 234, 212, 0.22)';
    ctx.fillRect(x + 8, y + 22, 7, 70);
    // 青瓦飞檐屋顶
    ctx.fillStyle = '#234e52';
    ctx.beginPath();
    ctx.moveTo(x - 1, y + 20);
    ctx.lineTo(x + 11, y + 7);
    ctx.lineTo(x + 25, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 金色牌匾
    ctx.fillStyle = '#d69e2e';
    ctx.fillRect(x + 5, y + 20, 13, 6);
    ctx.restore();
  }

  _drawDemonGate(ctx, x, y) {
    ctx.save();
    // 黑岩门柱
    ctx.fillStyle = '#2d1424';
    ctx.fillRect(x + 2, y + 20, 6, 74);
    ctx.fillRect(x + 14, y + 20, 6, 74);
    // 血红妖雾门洞
    ctx.fillStyle = 'rgba(229, 62, 62, 0.28)';
    ctx.fillRect(x + 8, y + 24, 6, 68);
    // 顶部恶魔双骨角
    ctx.strokeStyle = '#fc8181';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 20);
    ctx.quadraticCurveTo(x - 2, y + 8, x + 5, y + 4);
    ctx.moveTo(x + 16, y + 20);
    ctx.quadraticCurveTo(x + 24, y + 8, x + 17, y + 4);
    ctx.stroke();
    // 顶部妖眼
    ctx.fillStyle = '#fc8181';
    ctx.beginPath();
    ctx.arc(x + 11, y + 19, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawProjectile(ctx, p) {
    ctx.save();
    const angle = Math.atan2(p.ty - p.y, p.tx - p.x);
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    if (p.splashRadius > 0) {
      // 雷球 / 妖火法球
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      // 灵羽飞箭
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      // 箭头
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(2, -2.6);
      ctx.lineTo(2, 2.6);
      ctx.closePath();
      ctx.fill();
      // 箭羽
      ctx.strokeStyle = '#e6fffa';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(-10, -2.5);
      ctx.moveTo(-7, 0);
      ctx.lineTo(-10, 2.5);
      ctx.stroke();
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
      const drawSize = u.isBoss ? 72 : (u.isEliteMerged ? 50 : 42);
      const footY = u.y + (u.isBoss ? 18 : 11);

      // 脚底阴影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(u.x, footY, drawSize * 0.3, drawSize * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      // 精锐 / Boss 脚底旋转法阵
      if (u.isBoss || u.isEliteMerged) {
        ctx.strokeStyle = u.isBoss ? 'rgba(252, 129, 129, 0.85)' : 'rgba(251, 211, 141, 0.85)';
        ctx.lineWidth = u.isBoss ? 2 : 1.5;
        ctx.beginPath();
        ctx.ellipse(u.x, footY, drawSize * 0.38, drawSize * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 按状态平滑区分：待命微呼吸 / 奔跑轻倾起伏 / 攻击干脆前扑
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
        ctx.globalAlpha = 0.45;
        ctx.drawImage(spriteImg, -drawSize / 2, -drawSize + 3, drawSize, drawSize);
      }
      ctx.restore();

      // 头顶血条与 Boss 名称
      const barW = u.isBoss ? 50 : 24;
      const barH = u.isBoss ? 4.5 : 3;
      const bx = u.x - barW / 2;
      const by = footY - drawSize - 2;
      const ratio = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = u.side === 'ally' ? '#68d391' : '#fc8181';
      ctx.fillRect(bx, by, barW * ratio, barH);

      if (u.isBoss) {
        ctx.fillStyle = '#feb2b2';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(u.name, u.x, by - 4);
      }

      ctx.restore();
      return;
    }

    // 未配置贴图的次要小怪优雅回退到矢量角色绘制
    // 脚底阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 9 * scale, 8.5 * scale, 3.6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 合并精锐或 Boss 脚底光阵
    if (u.isBoss || u.isEliteMerged) {
      ctx.strokeStyle = u.isBoss ? 'rgba(252, 129, 129, 0.75)' : 'rgba(251, 211, 141, 0.75)';
      ctx.lineWidth = u.isBoss ? 2 : 1.4;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + 9 * scale, 11 * scale, 4.6 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(u.x, u.y - bob);
    ctx.scale(scale, scale);

    if (u.side === 'ally') {
      this._drawAllyCultivator(ctx, u, legSwing, atkSwing, isFlash);
    } else {
      this._drawEnemyMonster(ctx, u, legSwing, atkSwing, isFlash);
    }
    ctx.restore();

    // 头顶血条
    const barW = u.isBoss ? 44 : 20 * scale;
    const barH = u.isBoss ? 4.5 : 3;
    const bx = u.x - barW / 2;
    const by = u.y - (u.isBoss ? 32 : 18 * scale);
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = u.side === 'ally' ? '#68d391' : '#fc8181';
    ctx.fillRect(bx, by, barW * ratio, barH);

    // Boss 名字标签
    if (u.isBoss) {
      ctx.fillStyle = '#feb2b2';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(u.name, u.x, by - 4);
    }

    ctx.restore();
  }

  /**
   * Q 版国风修仙小人（朝右作战，含发髻/道冠/道袍/五官/双足/专属武器）
   */
  _drawAllyCultivator(ctx, u, legSwing, atkSwing, isFlash) {
    const id = u.id;
    const skin = isFlash ? '#ffffff' : '#fde2c4';
    const hair = '#1a202c';

    // 金丹真传：背后旋转金色大道光轮
    if (id === 'elixir') {
      ctx.save();
      ctx.translate(-1, -4);
      ctx.rotate(this.time * 2.2);
      ctx.strokeStyle = 'rgba(251, 211, 141, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 9.5, Math.sin(a) * 9.5);
        ctx.lineTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 走路双脚
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.5, 4);
    ctx.lineTo(-2.5 - legSwing * 0.7, 8.5);
    ctx.moveTo(2.5, 4);
    ctx.lineTo(2.5 + legSwing * 0.7, 8.5);
    ctx.stroke();

    // 身体道袍/铠甲
    const robeColor = isFlash
      ? '#ffffff'
      : id === 'sword'
        ? '#38b2ac'
        : id === 'archer'
          ? '#3182ce'
          : id === 'golem'
            ? '#975a16'
            : id === 'thunder'
              ? '#6b46c1'
              : '#f6e05e';
    const trimColor = id === 'elixir' ? '#ffffff' : id === 'golem' ? '#fbd38d' : '#e6fffa';

    ctx.fillStyle = robeColor;
    ctx.beginPath();
    if (id === 'golem') {
      // 玄甲傀儡宽厚方甲
      drawRoundRect(ctx, -6.5, -3.5, 13, 9.5, 2.5);
    } else {
      // 修士梯形道袍
      ctx.moveTo(-4.5, -2.5);
      ctx.lineTo(4.5, -2.5);
      ctx.lineTo(6.2, 5.8);
      ctx.lineTo(-6.2, 5.8);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 束腰金带
    ctx.fillStyle = '#f6ad55';
    ctx.fillRect(-4.8, 1, 9.6, 1.8);

    // Q 版头部
    if (id === 'golem') {
      // 墨玉机关头盔
      ctx.fillStyle = isFlash ? '#ffffff' : '#4a5568';
      drawRoundRect(ctx, -5.5, -11.5, 11, 8.5, 3);
      ctx.fill();
      ctx.strokeStyle = '#fbd38d';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 发光金色机关双瞳
      ctx.fillStyle = '#fbd38d';
      ctx.fillRect(0.2, -8, 2.2, 1.8);
      ctx.fillRect(3.2, -8, 2, 1.8);
    } else {
      // 圆润小脸
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(0, -7.2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      // 头发与刘海
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(-0.5, -8.3, 5.1, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      // 头顶发髻/道冠
      ctx.beginPath();
      ctx.arc(-0.5, -13.2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (id === 'sword') {
        // 青玉发簪
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4.5, -13.2);
        ctx.lineTo(3.5, -13.2);
        ctx.stroke();
      } else if (id === 'archer') {
        // 脑后苍蓝飘带
        ctx.strokeStyle = '#63b3ed';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-4.2, -10);
        ctx.quadraticCurveTo(-8.5, -9 + legSwing * 0.4, -10.5, -6);
        ctx.stroke();
      } else if (id === 'thunder' || id === 'elixir') {
        // 紫金/金莲法冠
        ctx.fillStyle = id === 'elixir' ? '#fbd38d' : '#d6bcfa';
        ctx.beginPath();
        ctx.moveTo(-3.2, -12.5);
        ctx.lineTo(-0.5, -16.8);
        ctx.lineTo(2.2, -12.5);
        ctx.closePath();
        ctx.fill();
      }
      // 灵动双眼（朝右看）
      ctx.fillStyle = '#1a202c';
      ctx.beginPath();
      ctx.arc(1.2, -7.2, 0.9, 0, Math.PI * 2);
      ctx.arc(3.6, -7.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 专属武器与攻击挥动
    ctx.save();
    ctx.translate(4.5, 0);
    if (id === 'sword') {
      // 青锋飞剑前刺/挥砍
      ctx.rotate(-0.45 + atkSwing * 1.1);
      ctx.fillStyle = '#d69e2e';
      ctx.fillRect(-1.5, -2.5, 3, 2);
      ctx.strokeStyle = '#81e6d9';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(0, -13);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(0, -13);
      ctx.stroke();
    } else if (id === 'archer') {
      // 弯弓 + 灵箭
      ctx.strokeStyle = '#fbd38d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -1, 6.2, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#90cdf4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-2 - atkSwing * 2, -1);
      ctx.lineTo(7, -1);
      ctx.stroke();
    } else if (id === 'golem') {
      // 前置巨型八卦玄盾
      ctx.translate(1.5 + atkSwing * 2, 0);
      ctx.fillStyle = '#2c5282';
      drawRoundRect(ctx, -2.5, -6.5, 5.5, 13, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#fbd38d';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#fbd38d';
      ctx.beginPath();
      ctx.arc(0.3, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'thunder') {
      // 紫霄雷杖 + 电弧法珠
      ctx.rotate(-0.15 + atkSwing * 0.5);
      ctx.strokeStyle = '#b794f4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -11);
      ctx.stroke();
      ctx.fillStyle = '#e9d8fd';
      ctx.beginPath();
      ctx.arc(0, -12.5, 2.8 + atkSwing * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'elixir') {
      // 鎏金仙剑
      ctx.rotate(-0.35 + atkSwing * 1.0);
      ctx.strokeStyle = '#fbd38d';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, -14.5);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, -14.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 敌方妖兽与 3 大 Boss 专属矢量造型（朝左作战）
   */
  _drawEnemyMonster(ctx, u, legSwing, atkSwing, isFlash) {
    const id = u.id;
    const fillMain = isFlash ? '#ffffff' : u.color;

    if (id === 'boss_bear') {
      // 裂地妖熊 Boss：魁梧巨熊 + 獠牙 + 巨爪
      ctx.fillStyle = isFlash ? '#ffffff' : '#742a2a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#feb2b2';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 熊头与双圆耳
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.arc(-5, -9, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-9.5, -14.5, 2.8, 0, Math.PI * 2);
      ctx.arc(-1, -14.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // 凶恶红眼与白色獠牙
      ctx.fillStyle = '#fefcbf';
      ctx.beginPath();
      ctx.arc(-8.2, -9.5, 1.4, 0, Math.PI * 2);
      ctx.arc(-4.8, -9.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-9.5, -5);
      ctx.lineTo(-8.5, -2);
      ctx.lineTo(-7.2, -5);
      ctx.moveTo(-5.5, -5);
      ctx.lineTo(-4.5, -2);
      ctx.lineTo(-3.2, -5);
      ctx.fill();
      // 拍地巨爪
      ctx.strokeStyle = '#feb2b2';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-8, -1);
      ctx.lineTo(-14 - atkSwing * 4, 4 - atkSwing * 4);
      ctx.stroke();
      return;
    }

    if (id === 'boss_frost') {
      // 玄冰妖尊 Boss：冰冠 + 寒袍 + 环绕冰棱
      ctx.fillStyle = isFlash ? '#ffffff' : '#2b6cb0';
      ctx.beginPath();
      ctx.moveTo(-7, -6);
      ctx.lineTo(7, -6);
      ctx.lineTo(10, 9);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#bee3f8';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // 冰面与冰晶王冠
      ctx.fillStyle = isFlash ? '#ffffff' : '#ebf8ff';
      ctx.beginPath();
      ctx.arc(0, -10.5, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#63b3ed';
      ctx.beginPath();
      ctx.moveTo(-6, -13);
      ctx.lineTo(-4, -20);
      ctx.lineTo(-1, -15);
      ctx.lineTo(0, -22);
      ctx.lineTo(2, -15);
      ctx.lineTo(5, -20);
      ctx.lineTo(6, -13);
      ctx.closePath();
      ctx.fill();
      // 冰蓝双瞳
      ctx.fillStyle = '#3182ce';
      ctx.fillRect(-3.8, -11, 2, 1.8);
      ctx.fillRect(-0.5, -11, 2, 1.8);
      // 环绕 3 枚旋转寒冰棱晶
      for (let i = 0; i < 3; i++) {
        const a = this.time * 2.5 + (Math.PI * 2 * i) / 3;
        const ix = Math.cos(a) * 14;
        const iy = -4 + Math.sin(a) * 6;
        ctx.fillStyle = '#90cdf4';
        ctx.beginPath();
        ctx.moveTo(ix, iy - 3.5);
        ctx.lineTo(ix + 2.5, iy);
        ctx.lineTo(ix, iy + 3.5);
        ctx.lineTo(ix - 2.5, iy);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }

    if (id === 'boss_abyss') {
      // 噬灵魔君 Boss：飘扬魔披风 + 弯曲双角 + 吞噬魔瞳
      ctx.fillStyle = isFlash ? '#ffffff' : '#322659';
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(9, -7);
      ctx.lineTo(13, 9);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d6bcfa';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // 魔头 + 暗金双弯角
      ctx.fillStyle = isFlash ? '#ffffff' : '#553c9a';
      ctx.beginPath();
      ctx.arc(-1, -11, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbd38d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5, -14.5);
      ctx.quadraticCurveTo(-11, -20, -6, -23);
      ctx.moveTo(3, -14.5);
      ctx.quadraticCurveTo(9, -20, 4, -23);
      ctx.stroke();
      // 猩红双目 + 胸口吞噬魔瞳
      ctx.fillStyle = '#fc8181';
      ctx.beginPath();
      ctx.arc(-4.2, -11.2, 1.4, 0, Math.PI * 2);
      ctx.arc(-0.8, -11.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b794f4';
      ctx.beginPath();
      ctx.arc(-1, 0, 3.2 + Math.sin(this.time * 6) * 0.7, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (id === 'wolf' || id === 'fox') {
      // 青丘妖狼 / 赤尾灵狐：兽身 + 尖耳 + 翘尾 + 四足
      ctx.strokeStyle = fillMain;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.lineTo(-5 + legSwing * 0.6, 8.5);
      ctx.moveTo(4, 4);
      ctx.lineTo(5 - legSwing * 0.6, 8.5);
      ctx.stroke();
      // 蓬松尾巴
      ctx.fillStyle = id === 'fox' ? '#feb2b2' : fillMain;
      ctx.beginPath();
      ctx.ellipse(8.5, -1.5, id === 'fox' ? 5.2 : 3.5, 2.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // 兽躯
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 7.2, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // 兽首 + 双尖耳
      ctx.beginPath();
      ctx.arc(-5.5, -3.2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7.8, -6.5);
      ctx.lineTo(-6.5, -11.2);
      ctx.lineTo(-4.2, -7);
      ctx.moveTo(-4.2, -7);
      ctx.lineTo(-2.2, -11.2);
      ctx.lineTo(-1.2, -6);
      ctx.fill();
      // 亮瞳
      ctx.fillStyle = '#fefcbf';
      ctx.beginPath();
      ctx.arc(-7.2, -3.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (id === 'spider') {
      // 幽毒蛛妖：6条摆动蛛腿 + 圆腹 + 三毒眼
      ctx.strokeStyle = '#276749';
      ctx.lineWidth = 1.5;
      for (let s = -1; s <= 1; s++) {
        const lift = Math.sin(this.time * 14 + s * 2) * 1.8;
        ctx.beginPath();
        ctx.moveTo(-2, s * 2);
        ctx.lineTo(-9, s * 4 + lift);
        ctx.moveTo(2, s * 2);
        ctx.lineTo(9, s * 4 - lift);
        ctx.stroke();
      }
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.ellipse(2, 0, 6.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a202c';
      ctx.beginPath();
      ctx.arc(-4.2, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#68d391';
      ctx.fillRect(-6.8, -1.6, 1.3, 1.3);
      ctx.fillRect(-6.8, 0.4, 1.3, 1.3);
      ctx.fillRect(-5.2, -0.6, 1.3, 1.3);
      return;
    }

    if (id === 'wraith') {
      // 幽冥鬼魅：漂浮幽灵斗篷 + 双鬼火眼
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.arc(0, -6.5, 5.4, Math.PI, 0);
      ctx.lineTo(6.5, 6);
      ctx.lineTo(2.2, 3.2);
      ctx.lineTo(0, 6.5);
      ctx.lineTo(-2.4, 3.2);
      ctx.lineTo(-6.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1a202c';
      ctx.beginPath();
      ctx.arc(-1.5, -6, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#81e6d9';
      ctx.fillRect(-3.6, -6.6, 1.6, 1.6);
      ctx.fillRect(-0.8, -6.6, 1.6, 1.6);
      return;
    }

    if (id === 'rock' || id === 'ice_golem') {
      // 山岩妖傀 / 寒渊冰傀：厚重块状巨人
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.moveTo(-7.5, -6);
      ctx.lineTo(-3, -11.5);
      ctx.lineTo(4.5, -11);
      ctx.lineTo(8, -5);
      ctx.lineTo(6.8, 6.5);
      ctx.lineTo(-6.8, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = id === 'ice_golem' ? '#ebf8ff' : '#4a5568';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = id === 'ice_golem' ? '#2b6cb0' : '#fc8181';
      ctx.fillRect(-4.8, -6.5, 2.2, 1.8);
      ctx.fillRect(-1.2, -6.5, 2.2, 1.8);
      return;
    }

    // 熔岩魔卫 / 赤炎魔祭：双角恶魔身躯 + 武器
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-2.5, 4);
    ctx.lineTo(-2.5 + legSwing * 0.6, 8.5);
    ctx.moveTo(2.5, 4);
    ctx.lineTo(2.5 - legSwing * 0.6, 8.5);
    ctx.stroke();
    ctx.fillStyle = fillMain;
    drawRoundRect(ctx, -5.8, -3.5, 11.6, 9, 2.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -8, 4.8, 0, Math.PI * 2);
    ctx.fill();
    // 恶魔双角
    ctx.strokeStyle = '#fbd38d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.2, -11.5);
    ctx.lineTo(-5.5, -15);
    ctx.moveTo(3.2, -11.5);
    ctx.lineTo(5.5, -15);
    ctx.stroke();
    ctx.fillStyle = '#fefcbf';
    ctx.fillRect(-3.2, -8.8, 1.6, 1.5);
    ctx.fillRect(-0.6, -8.8, 1.6, 1.5);
    // 左持魔斧/法杖
    ctx.strokeStyle = '#feb2b2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(-9 - atkSwing * 3, -9);
    ctx.stroke();
  }

  _drawBoardDivider(ctx, physics) {
    // 分界金线
    const grad = ctx.createLinearGradient(0, BOARD_TOP, LOGICAL_WIDTH, BOARD_TOP);
    grad.addColorStop(0, 'rgba(94, 234, 212, 0.1)');
    grad.addColorStop(0.5, 'rgba(246, 173, 85, 0.8)');
    grad.addColorStop(1, 'rgba(94, 234, 212, 0.1)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, BOARD_TOP);
    ctx.lineTo(LOGICAL_WIDTH, BOARD_TOP);
    ctx.stroke();

    // 顶部落球玉漏口
    const cx = LOGICAL_WIDTH / 2;
    ctx.fillStyle = '#1b364d';
    ctx.strokeStyle = '#fbd38d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 22, BOARD_TOP);
    ctx.lineTo(cx + 22, BOARD_TOP);
    ctx.lineTo(cx + 12, BOARD_TOP + 16);
    ctx.lineTo(cx - 12, BOARD_TOP + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 盘面干扰词条徽章
    if (physics.hazard && physics.hazard.label) {
      ctx.fillStyle = 'rgba(128, 90, 213, 0.25)';
      drawRoundRect(ctx, 14, BOARD_TOP + 6, 118, 20, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(183, 148, 244, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e9d8fd';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`✦ ${physics.hazard.label}`, 20, BOARD_TOP + 19);
    }
  }

  _drawPegBoard(ctx, physics, selectedHandSlotIndex, phase) {
    // 强风流线动画
    if (physics.hazard && physics.hazard.type === 'wind') {
      const dir = (physics.hazard.strength || 60) >= 0 ? 1 : -1;
      ctx.save();
      ctx.strokeStyle = 'rgba(129, 230, 217, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const y = BOARD_TOP + 55 + i * 44;
        const offset = ((this.time * 90 * dir + i * 70) % LOGICAL_WIDTH + LOGICAL_WIDTH) % LOGICAL_WIDTH;
        ctx.beginPath();
        ctx.moveTo(offset - 25 * dir, y);
        ctx.lineTo(offset + 25 * dir, y);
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
      grad.addColorStop(0.45, 'rgba(128, 90, 213, 0.65)');
      grad.addColorStop(1, 'rgba(128, 90, 213, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, v.pullRadius * 0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#d6bcfa';
      ctx.lineWidth = 2;
      for (let arm = 0; arm < 3; arm++) {
        const baseA = (Math.PI * 2 * arm) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius, baseA, baseA + 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 阵眼钉子
    const canPlace = phase === 'PREPARE' && selectedHandSlotIndex !== null && selectedHandSlotIndex >= 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);

    for (let i = 0; i < physics.pegs.length; i++) {
      const peg = physics.pegs[i];
      if (peg.destroyed) continue;

      ctx.save();
      if (peg.specialPinId) {
        const pinCfg = SPECIAL_PINS[peg.specialPinId];
        // 光晕
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius + 3 + peg.hitFlash * 5, 0, Math.PI * 2);
        ctx.fillStyle = `${pinCfg.color}33`;
        ctx.fill();

        // 符箓阵眼主体
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius, 0, Math.PI * 2);
        ctx.fillStyle = pinCfg.bgColor;
        ctx.fill();
        ctx.strokeStyle = pinCfg.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 符箓铭文
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pinCfg.shortName, peg.x, peg.y + 0.5);
      } else {
        // 可放置提示虚线圈
        if (canPlace && !peg.locked) {
          ctx.beginPath();
          ctx.arc(peg.x, peg.y, peg.radius + 4 + pulse * 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(94, 234, 212, ${0.22 + pulse * 0.25})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // 普通阵眼 / 顶行镇盘钉
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, peg.radius + peg.hitFlash * 2.5, 0, Math.PI * 2);
        if (peg.locked) {
          ctx.fillStyle = '#fbd38d';
        } else {
          ctx.fillStyle = peg.hitFlash > 0.15 ? '#e6fffa' : '#4a7c8c';
        }
        ctx.fill();
        ctx.strokeStyle = peg.locked ? '#fffaf0' : 'rgba(129, 230, 217, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 底部 7 个灵泉杯口
    const cupWidth = (BOARD_RIGHT - BOARD_LEFT) / CUP_COUNT;
    for (let c = 0; c < CUP_COUNT; c++) {
      const cx = BOARD_LEFT + c * cupWidth;
      const mult = physics.cups[c];
      const isHigh = mult >= 10;
      const isMid = mult >= 4 && mult < 10;
      const flash = physics.cupFlash[c];
      const frozen = physics.cupFrozen[c];

      ctx.save();
      drawRoundRect(ctx, cx + 2, CUP_TOP, cupWidth - 4, BOARD_BOTTOM - CUP_TOP, 7);
      if (frozen) {
        ctx.fillStyle = 'rgba(66, 153, 225, 0.35)';
      } else if (isHigh) {
        ctx.fillStyle = `rgba(214, 158, 46, ${0.28 + flash * 0.45})`;
      } else if (isMid) {
        ctx.fillStyle = `rgba(56, 178, 172, ${0.22 + flash * 0.4})`;
      } else {
        ctx.fillStyle = `rgba(74, 85, 104, ${0.26 + flash * 0.35})`;
      }
      ctx.fill();

      ctx.strokeStyle = frozen
        ? '#90cdf4'
        : isHigh
          ? '#fbd38d'
          : isMid
            ? '#5eead4'
            : 'rgba(160, 174, 192, 0.45)';
      ctx.lineWidth = isHigh || flash > 0.2 ? 2 : 1.2;
      ctx.stroke();

      // 进杯冲天光柱
      if (flash > 0.05) {
        const beamGrad = ctx.createLinearGradient(0, CUP_TOP - 55, 0, CUP_TOP + 10);
        beamGrad.addColorStop(0, 'rgba(251, 211, 141, 0)');
        beamGrad.addColorStop(1, isHigh ? `rgba(251, 211, 141, ${flash * 0.55})` : `rgba(94, 234, 212, ${flash * 0.45})`);
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx + 3, CUP_TOP - 55, cupWidth - 6, 65);
      }

      // 杯口倍率文字
      ctx.fillStyle = frozen ? '#ebf8ff' : isHigh ? '#fbd38d' : isMid ? '#81e6d9' : '#cbd5e0';
      ctx.font = `bold ${isHigh ? 13 : 12}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${mult}×`, cx + cupWidth / 2, CUP_TOP + 22);
      if (frozen) {
        ctx.font = 'bold 9px sans-serif';
        ctx.fillStyle = '#90cdf4';
        ctx.fillText('冰封', cx + cupWidth / 2, CUP_TOP + 37);
      }
      ctx.restore();
    }

    // 灵珠与拖尾
    for (let i = 0; i < physics.balls.length; i++) {
      const b = physics.balls[i];
      ctx.save();
      // 拖尾
      for (let t = 0; t < b.trail.length; t++) {
        const pt = b.trail[t];
        const ratio = (t + 1) / b.trail.length;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.radius * ratio * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = `${b.color}${Math.floor(ratio * 90).toString(16).padStart(2, '0')}`;
        ctx.fill();
      }
      // 球体
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.strokeStyle = b.atkMul > 1.1 ? '#fbd38d' : b.hpMul > 1.1 ? '#90cdf4' : '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#071921';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x, b.y + 0.5);
      ctx.restore();
    }

    // 粒子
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

    // 钉板飘字
    for (let i = 0; i < physics.floatingTexts.length; i++) {
      const ft = physics.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.6);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}

module.exports = {
  GameRenderer
};
