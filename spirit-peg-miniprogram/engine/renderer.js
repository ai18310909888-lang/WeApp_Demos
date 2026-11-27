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
    // 左侧宗门山门阵基
    ctx.save();
    drawRoundRect(ctx, 4, ARENA_TOP + 22, 18, 90, 6);
    ctx.fillStyle = '#1b434d';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 护山大阵血条
    const hpRatio = Math.max(0, battle.baseHp / battle.baseMaxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(6, ARENA_TOP + 6, 62, 7);
    ctx.fillStyle = hpRatio > 0.35 ? '#5eead4' : '#fc8181';
    ctx.fillRect(6, ARENA_TOP + 6, 62 * hpRatio, 7);
    ctx.fillStyle = '#cbd5e0';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`山门 ${Math.ceil(battle.baseHp)}`, 6, ARENA_TOP + 3);

    // 右侧妖窟阵门
    drawRoundRect(ctx, LOGICAL_WIDTH - 22, ARENA_TOP + 22, 18, 90, 6);
    ctx.fillStyle = '#4a1d2a';
    ctx.fill();
    ctx.strokeStyle = '#fc8181';
    ctx.lineWidth = 1.5;
    ctx.stroke();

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

      // 收缩倒计时内环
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

    // 按 Y 轴深度排序渲染全部单位
    const allUnits = battle.allyUnits.concat(battle.enemyUnits).sort((a, b) => a.y - b.y);
    for (let i = 0; i < allUnits.length; i++) {
      this._drawUnit(ctx, allUnits[i]);
    }

    // 远程灵箭/法球抛射物
    for (let i = 0; i < battle.projectiles.length; i++) {
      const p = battle.projectiles[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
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
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ef.x - ef.radius, ef.y - ef.radius * 0.6);
        ctx.lineTo(ef.x + ef.radius, ef.y + ef.radius * 0.6);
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
      ctx.fillStyle = 'rgba(13, 27, 42, 0.55)';
      drawRoundRect(ctx, 84, 152, 192, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#fbd38d';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('下方放置符箓阵眼后点击开启聚灵', 180, 168);
    }

    ctx.restore();
  }

  _drawUnit(ctx, u) {
    ctx.save();
    // 脚底阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + u.radius * 0.75, u.radius * 0.9, u.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 合并精锐或 Boss 光环
    if (u.isBoss || u.isEliteMerged) {
      ctx.beginPath();
      ctx.arc(u.x, u.y, u.radius + 3, 0, Math.PI * 2);
      ctx.strokeStyle = u.isBoss ? '#fc8181' : '#fbd38d';
      ctx.lineWidth = u.isBoss ? 2 : 1.5;
      ctx.stroke();
    }

    // 主体圆形法身
    ctx.beginPath();
    ctx.arc(u.x, u.y, u.radius, 0, Math.PI * 2);
    ctx.fillStyle = u.hitFlash > 0.2 ? '#ffffff' : u.color;
    ctx.fill();
    ctx.strokeStyle = u.side === 'ally' ? '#e6fffa' : '#2d0a12';
    ctx.lineWidth = u.isBoss ? 2 : 1.2;
    ctx.stroke();

    // 铭文标识
    ctx.fillStyle = u.side === 'ally' ? '#071921' : '#ffffff';
    ctx.font = `bold ${u.isBoss ? 10 : 8}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(u.shortName, u.x, u.y + 0.5);

    // 血条
    const barW = u.isBoss ? 38 : u.radius * 2.1;
    const barH = u.isBoss ? 4.5 : 3;
    const bx = u.x - barW / 2;
    const by = u.y - u.radius - 7;
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = u.side === 'ally' ? '#68d391' : '#fc8181';
    ctx.fillRect(bx, by, barW * ratio, barH);

    ctx.restore();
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
