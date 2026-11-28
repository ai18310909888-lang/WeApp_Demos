/**
 * 八卦聚灵盘 - 固定步长 2D 确定性物理引擎（独立局部坐标系 300 × 400）
 * 支持横屏双栏与竖屏双区无缝适配，9 槽高对比倍率盘，防御风死循环多重保底
 */

const { createPRNG } = require('./prng');
const { PLAYER_UNITS } = require('../data/units');
const { SPECIAL_PINS, getPinStats } = require('../data/pins');

const BOARD_W = 420;
const BOARD_H = 316;
const BOARD_TOP = 50;
const BOARD_BOTTOM = 308;
const BOARD_LEFT = 10;
const BOARD_RIGHT = 410;
const CUP_TOP = 264;
const CUP_COUNT = 9;

const FIXED_DT = 1 / 60;
const SUBSTEPS = 2;
const BASE_GRAVITY = 780;
const BALL_RADIUS = 7.6;
const PEG_RADIUS = 6.2;
const SPECIAL_PEG_RADIUS = 11.2;
const MAX_ACTIVE_BALLS = 14;
const MAX_SPRING_HITS_PER_BALL = 1;
const BALL_FORCE_GRAVITY_AGE = 3.5;
const BALL_MAX_AGE = 5.0;

function formatCupMult(mult) {
  if (mult >= 10 || Math.abs(mult - Math.round(mult)) < 0.05) {
    return `${Math.round(mult)}×`;
  }
  return `${Number(mult).toFixed(1)}×`;
}

class PegBoardPhysics {
  constructor(options) {
    this.seed = options.seed || 12345;
    this.rng = createPRNG(this.seed);
    this.cups = (options.cups || [12, 4.2, 2.1, 0.9, 0.5, 0.9, 2.1, 4.2, 12]).slice();
    while (this.cups.length < CUP_COUNT) this.cups.push(1);
    this.cups = this.cups.slice(0, CUP_COUNT);
    this.baseCups = this.cups.slice();
    this.hazard = options.hazard || null;
    this.pinLevels = options.pinLevels || {};
    this.onBallEnterCup = options.onBallEnterCup || (() => {});
    this.onEvent = options.onEvent || (() => {});

    this.pegs = [];
    this.balls = [];
    this.ballQueue = [];
    this.particles = [];
    this.floatingTexts = [];
    this.cupFlash = new Array(CUP_COUNT).fill(0);
    this.cupFrozen = new Array(CUP_COUNT).fill(false);
    this.cupFrozenHits = new Array(CUP_COUNT).fill(0);

    this.dropTimer = 0;
    this.quakeTimer = 0;
    this.vortexAngle = 0;
    this.isDropping = false;
    this.dropFinished = false;
    this.dropIndex = 0;
    this.totalBallsCount = 0;
    this.droppedBallsCount = 0;
    this.vortexPos = null;

    this._initBoard();
  }

  _initBoard() {
    this.pegs = [];
    // 精简为 6 排宽敞黄金交错玉盾，灵珠干脆下落不反复弹跳、点选更顺手
    const rows = 6;
    const startY = BOARD_TOP + 44;
    const endY = CUP_TOP - 22;
    const rowSpacing = (endY - startY) / (rows - 1);
    const colSpacing = 46;
    const centerX = BOARD_W / 2;

    let idCounter = 0;
    for (let r = 0; r < rows; r++) {
      const cols = Math.min(8, 3 + r);
      const totalW = (cols - 1) * colSpacing;
      const startX = centerX - totalW / 2;
      for (let c = 0; c < cols; c++) {
        const x = startX + c * colSpacing;
        const y = startY + r * rowSpacing;
        const isLocked = r === 0 && c === Math.floor(cols / 2);
        this.pegs.push({
          index: idCounter++,
          row: r,
          col: c,
          x,
          y,
          radius: PEG_RADIUS,
          locked: isLocked,
          destroyed: false,
          specialPinId: null,
          specialLevel: 1,
          remainingSplits: 0,
          hitFlash: 0
        });
      }
    }

    this._initHazard();
  }

  _initHazard() {
    this.cupFrozen.fill(false);
    this.cupFrozenHits.fill(0);
    this.vortexPos = null;

    if (!this.hazard) return;
    if (this.hazard.type === 'frozen_cups' && Array.isArray(this.hazard.cupIndices)) {
      this.hazard.cupIndices.forEach((idx) => {
        if (idx >= 0 && idx < CUP_COUNT) {
          this.cupFrozen[idx] = true;
          this.cupFrozenHits[idx] = 2;
        }
      });
    } else if (this.hazard.type === 'vortex') {
      this.vortexPos = {
        x: BOARD_W / 2,
        y: BOARD_TOP + 120,
        radius: 16,
        pullRadius: 68
      };
    }
  }

  applyEdgeCupBoost(multiplier) {
    this.cups[0] = Number((this.cups[0] * multiplier).toFixed(1));
    this.cups[CUP_COUNT - 1] = Number((this.cups[CUP_COUNT - 1] * multiplier).toFixed(1));
  }

  placeSpecialPin(pegIndex, pinId) {
    const peg = this.pegs[pegIndex];
    if (!peg || peg.locked || peg.destroyed) return false;
    if (!SPECIAL_PINS[pinId]) return false;

    const lv = this.pinLevels[pinId] || 1;
    const stats = getPinStats(pinId, lv);
    peg.specialPinId = pinId;
    peg.specialLevel = lv;
    peg.radius = SPECIAL_PEG_RADIUS;
    peg.remainingSplits = pinId === 'split' ? Math.round(stats.value) : 0;
    peg.hitFlash = 1.0;
    return true;
  }

  removeSpecialPin(pegIndex) {
    const peg = this.pegs[pegIndex];
    if (!peg || !peg.specialPinId) return null;
    const removed = peg.specialPinId;
    peg.specialPinId = null;
    peg.radius = PEG_RADIUS;
    peg.remainingSplits = 0;
    return removed;
  }

  getSpecialPlacements() {
    return this.pegs
      .filter((p) => p.specialPinId && !p.destroyed)
      .map((p) => ({ pegIndex: p.index, pinId: p.specialPinId }));
  }

  findPegAt(x, y, maxDist = 20) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      if (p.destroyed) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  prepareRound(roundSeed) {
    this.rng = createPRNG(roundSeed || this.seed);
    this.balls = [];
    this.ballQueue = [];
    this.isDropping = false;
    this.dropFinished = false;
    this.dropTimer = 0;
    this.dropIndex = 0;
    this.quakeTimer = 0;

    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      p.destroyed = false;
      if (p.specialPinId) {
        const stats = getPinStats(p.specialPinId, p.specialLevel);
        p.remainingSplits = p.specialPinId === 'split' ? Math.round(stats.value) : 0;
      }
    }
    this._initHazard();
  }

  startDrop(ballUnitIds, roundSeed) {
    this.rng = createPRNG(roundSeed || this.seed);
    this.ballQueue = (ballUnitIds || []).slice();
    this.totalBallsCount = this.ballQueue.length;
    this.droppedBallsCount = 0;
    this.balls = [];
    this.isDropping = true;
    this.dropFinished = false;
    this.dropTimer = 0.06;
    this.dropIndex = 0;
  }

  /**
   * 战斗中追加空投灵珠（用于激励视频复活天兵增援等场景）
   */
  enqueueBalls(ballUnitIds) {
    if (!Array.isArray(ballUnitIds) || ballUnitIds.length === 0) return;
    this.ballQueue = this.ballQueue.concat(ballUnitIds);
    this.totalBallsCount += ballUnitIds.length;
    this.isDropping = true;
    this.dropFinished = false;
    this.dropTimer = 0.05;
  }

  _spawnNextBall() {
    if (this.ballQueue.length === 0) return;
    const unitId = this.ballQueue.shift();
    this.droppedBallsCount += 1;
    const unitCfg = PLAYER_UNITS[unitId] || PLAYER_UNITS.sword;
    const jitter = (this.rng() - 0.5) * 12;
    const vx = (this.rng() - 0.5) * 26;
    this.balls.push({
      id: ++this.dropIndex,
      unitId,
      color: unitCfg.ballColor,
      accent: unitCfg.accent,
      label: unitCfg.shortName,
      x: BOARD_W / 2 + jitter,
      y: BOARD_TOP + 22,
      vx,
      vy: 38,
      radius: BALL_RADIUS,
      atkMul: 1.0,
      hpMul: 1.0,
      splashBonus: false,
      splitCooldown: 0,
      springCooldown: 0,
      springHits: 0,
      hitCooldowns: {},
      stuckTime: 0,
      age: 0,
      trail: []
    });
  }

  step(dt) {
    this.vortexAngle += dt * 3.6;
    for (let i = 0; i < CUP_COUNT; i++) {
      if (this.cupFlash[i] > 0) this.cupFlash[i] = Math.max(0, this.cupFlash[i] - dt * 2.2);
    }
    for (let i = 0; i < this.pegs.length; i++) {
      if (this.pegs[i].hitFlash > 0) {
        this.pegs[i].hitFlash = Math.max(0, this.pegs[i].hitFlash - dt * 3.5);
      }
    }
    this._updateParticles(dt);

    if (!this.isDropping) return;

    // 边打边落珠：每 0.48 秒依次掉一颗，形成持续实时增援节奏
    if (this.ballQueue.length > 0) {
      this.dropTimer -= dt;
      if (this.dropTimer <= 0) {
        this._spawnNextBall();
        this.dropTimer = 0.48;
      }
    }

    let quakeImpulse = 0;
    if (this.hazard && this.hazard.type === 'quake') {
      this.quakeTimer += dt;
      if (this.quakeTimer >= 1.15) {
        this.quakeTimer = 0;
        quakeImpulse = (this.rng() - 0.5) * 78;
        this.floatingTexts.push({
          x: BOARD_W / 2,
          y: BOARD_TOP + 28,
          text: '震盘！',
          color: '#feb2b2',
          life: 0.7
        });
      }
    }

    const subDt = dt / SUBSTEPS;
    const gravity = this.hazard && this.hazard.type === 'low_gravity'
      ? BASE_GRAVITY * 0.58
      : BASE_GRAVITY;
    const windAccel = this.hazard && this.hazard.type === 'wind'
      ? (this.hazard.strength || 60)
      : 0;

    for (let s = 0; s < SUBSTEPS; s++) {
      this._physicsSubstep(subDt, gravity, windAccel, s === 0 ? quakeImpulse : 0);
    }

    if (this.ballQueue.length === 0 && this.balls.length === 0 && !this.dropFinished) {
      this.isDropping = false;
      this.dropFinished = true;
      this.onEvent({ type: 'drop_complete' });
    }
  }

  _settleBallIntoCup(b, indexInList) {
    const cupWidth = (BOARD_RIGHT - BOARD_LEFT) / CUP_COUNT;
    let cupIdx = Math.floor((b.x - BOARD_LEFT) / cupWidth);
    cupIdx = Math.max(0, Math.min(CUP_COUNT - 1, cupIdx));
    let mult = this.cups[cupIdx];

    if (this.cupFrozen[cupIdx]) {
      this.cupFrozenHits[cupIdx] -= 1;
      if (this.cupFrozenHits[cupIdx] <= 0) {
        this.cupFrozen[cupIdx] = false;
        this.floatingTexts.push({
          x: BOARD_LEFT + (cupIdx + 0.5) * cupWidth,
          y: CUP_TOP - 8,
          text: '破冰解封！',
          color: '#90cdf4',
          life: 1.0
        });
      } else {
        mult = Math.max(0.5, Number((mult * 0.35).toFixed(1)));
        this.floatingTexts.push({
          x: BOARD_LEFT + (cupIdx + 0.5) * cupWidth,
          y: CUP_TOP - 8,
          text: '冰封减效!',
          color: '#90cdf4',
          life: 0.9
        });
      }
    }

    this.cupFlash[cupIdx] = 1.0;
    const cupCenterX = BOARD_LEFT + (cupIdx + 0.5) * cupWidth;
    this._spawnParticles(cupCenterX, CUP_TOP + 12, mult >= 4 ? '#fbd38d' : b.color, mult >= 4 ? 14 : 7);
    this.floatingTexts.push({
      x: cupCenterX,
      y: CUP_TOP - 4,
      text: `${b.label} ${formatCupMult(mult)}`,
      color: mult >= 4 ? '#fbd38d' : (mult < 1 ? '#cbd5e0' : '#81e6d9'),
      life: 1.15
    });

    this.onBallEnterCup(b, cupIdx, mult);
    this.balls.splice(indexInList, 1);
  }

  _physicsSubstep(dt, gravity, windAccel, quakeImpulse) {
    const cupWidth = (BOARD_RIGHT - BOARD_LEFT) / CUP_COUNT;
    const newlySpawned = [];

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += dt;
      if (b.splitCooldown > 0) b.splitCooldown -= dt;
      if (b.springCooldown > 0) b.springCooldown -= dt;
      if (b.hitCooldowns) {
        const keys = Object.keys(b.hitCooldowns);
        for (let k = 0; k < keys.length; k++) {
          b.hitCooldowns[keys[k]] -= dt;
          if (b.hitCooldowns[keys[k]] <= 0) delete b.hitCooldowns[keys[k]];
        }
      }

      // 硬性最大寿命保底：超过 5 秒强制落入正下方杯口，100% 杜绝无限弹跳卡死
      if (b.age >= BALL_MAX_AGE) {
        this._settleBallIntoCup(b, i);
        continue;
      }

      // 拖尾采样
      if (b.trail.length === 0 || Math.hypot(b.x - b.trail[b.trail.length - 1].x, b.y - b.trail[b.trail.length - 1].y) > 4) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 6) b.trail.shift();
      }

      // 超过 3.5 秒启动强重力加速直落，不再受低重力/御风/黑洞拖延
      const forcingDown = b.age >= BALL_FORCE_GRAVITY_AGE;
      const effGravity = forcingDown ? BASE_GRAVITY * 2.2 : gravity;
      b.vy += effGravity * dt;
      if (forcingDown && b.vy < 120) {
        b.vy = 120;
      }
      b.vx += windAccel * dt + quakeImpulse;

      // 噬灵黑洞引力与吞噬（加速直落期免疫黑洞拖死）
      if (this.vortexPos && !forcingDown) {
        const dx = this.vortexPos.x - b.x;
        const dy = this.vortexPos.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < this.vortexPos.radius + b.radius * 0.4) {
          this._spawnParticles(b.x, b.y, '#b794f4', 10);
          this.floatingTexts.push({
            x: b.x,
            y: b.y,
            text: '灵珠被吞！',
            color: '#d6bcfa',
            life: 0.9
          });
          this.balls.splice(i, 1);
          continue;
        } else if (dist < this.vortexPos.pullRadius && dist > 1) {
          const pull = (1 - dist / this.vortexPos.pullRadius) * 380;
          b.vx += (dx / dist) * pull * dt;
          b.vy += (dy / dist) * pull * dt;
        }
      }

      // 空气阻尼与限速
      b.vx *= 0.996;
      b.vy *= 0.998;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 540) {
        b.vx = (b.vx / speed) * 540;
        b.vy = (b.vy / speed) * 540;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // 顶部防飞出上界
      if (b.y - b.radius < BOARD_TOP + 6) {
        b.y = BOARD_TOP + 6 + b.radius;
        b.vy = Math.abs(b.vy) * 0.45 + 30;
      }

      // 防卡死保底
      if (speed < 22) {
        b.stuckTime += dt;
        if (b.stuckTime > 0.35) {
          b.vx += (this.rng() > 0.5 ? 1 : -1) * 80;
          b.vy += 65;
          b.stuckTime = 0;
        }
      } else {
        b.stuckTime = 0;
      }

      // 左右墙壁低弹贴壁导流
      if (b.x - b.radius < BOARD_LEFT) {
        b.x = BOARD_LEFT + b.radius;
        b.vx = Math.abs(b.vx) * 0.46 + 8;
      } else if (b.x + b.radius > BOARD_RIGHT) {
        b.x = BOARD_RIGHT - b.radius;
        b.vx = -Math.abs(b.vx) * 0.46 - 8;
      }

      // 与阵眼钉子碰撞
      for (let j = 0; j < this.pegs.length; j++) {
        const peg = this.pegs[j];
        if (peg.destroyed) continue;
        const dx = b.x - peg.x;
        const dy = b.y - peg.y;
        const minDist = b.radius + peg.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            // 玉珠分流手感：干脆侧向滑离，严控上弹高度，杜绝同一颗钉反复蹦跳
            const restitution = forcingDown ? 0.16 : 0.30;
            b.vx -= (1 + restitution) * vn * nx;
            b.vy -= (1 + restitution) * vn * ny;
            if (b.vy < -48) b.vy = -48;
            // 确保侧向有干脆的滑出速度，避免贴着钉顶磨蹭
            const slideDir = nx >= 0 ? 1 : -1;
            if (Math.abs(b.vx) < 62) {
              b.vx = slideDir * (68 + this.rng() * 24);
            } else {
              b.vx += (this.rng() - 0.5) * 14;
            }
          }

          const onCooldown = b.hitCooldowns && b.hitCooldowns[peg.index] > 0;
          if (!onCooldown) {
            if (!b.hitCooldowns) b.hitCooldowns = {};
            b.hitCooldowns[peg.index] = 0.20;
            peg.hitFlash = 1.0;
            if (!forcingDown) {
              this._handlePegSpecial(peg, b, nx, ny, newlySpawned);
            }
          }
        }
      }

      // 杯口隔板碰撞
      if (b.y + b.radius > CUP_TOP) {
        for (let k = 1; k < CUP_COUNT; k++) {
          const wallX = BOARD_LEFT + k * cupWidth;
          const distToWall = Math.abs(b.x - wallX);
          if (distToWall < b.radius + 1.8) {
            if (b.x < wallX) {
              b.x = wallX - b.radius - 1.8;
              b.vx = -Math.abs(b.vx) * 0.42;
            } else {
              b.x = wallX + b.radius + 1.8;
              b.vx = Math.abs(b.vx) * 0.42;
            }
          }
        }
      }

      // 落入杯口结算
      if (b.y >= BOARD_BOTTOM - 10) {
        this._settleBallIntoCup(b, i);
      }
    }

    for (let i = 0; i < newlySpawned.length; i++) {
      if (this.balls.length < MAX_ACTIVE_BALLS) {
        this.balls.push(newlySpawned[i]);
      }
    }
  }

  _handlePegSpecial(peg, ball, nx, ny, newlySpawned) {
    if (!peg.specialPinId) {
      this._spawnParticles(peg.x, peg.y, '#81e6d9', 3);
      this.onEvent({ type: 'peg_hit', row: peg.row });
      return;
    }

    this.onEvent({ type: 'special_hit', pinId: peg.specialPinId });
    const stats = getPinStats(peg.specialPinId, peg.specialLevel);
    const pinId = peg.specialPinId;

    if (pinId === 'bomb') {
      peg.destroyed = true;
      peg.specialPinId = null;
      ball.atkMul += stats.value;
      ball.splashBonus = true;

      for (let k = 0; k < this.pegs.length; k++) {
        const other = this.pegs[k];
        if (other !== peg && !other.locked && !other.specialPinId && !other.destroyed) {
          const d = Math.hypot(other.x - peg.x, other.y - peg.y);
          if (d <= 56) {
            other.destroyed = true;
            this._spawnParticles(other.x, other.y, '#fc8181', 5);
          }
        }
      }
      for (let c = 0; c < CUP_COUNT; c++) {
        if (this.cupFrozen[c]) {
          this.cupFrozen[c] = false;
          this.cupFrozenHits[c] = 0;
          break;
        }
      }
      ball.vx += (ball.x >= BOARD_W / 2 ? 1 : -1) * 145;
      ball.vy = Math.max(20, ball.vy * 0.4);
      this._spawnParticles(peg.x, peg.y, '#fc8181', 14);
      this.floatingTexts.push({ x: peg.x, y: peg.y - 10, text: '天雷破阵！', color: '#feb2b2', life: 0.9 });
    } else if (pinId === 'spring') {
      // 御风阵改为【顺风导轨】：不往天上乱抛，单球触发 1 次强劲横向斜下甩向两翼 12×！
      if (ball.springHits >= MAX_SPRING_HITS_PER_BALL || ball.springCooldown > 0) {
        return;
      }
      ball.springHits += 1;
      ball.springCooldown = 0.35;
      const sideDir = ball.x >= BOARD_W / 2 ? 1 : -1;
      const boost = Math.min(1.9, stats.value);
      ball.vx = sideDir * (190 * boost) + nx * 30;
      ball.vy = Math.max(45, Math.abs(ball.vy) * 0.35);
      this._spawnParticles(peg.x, peg.y, '#68d391', 9);
      this.floatingTexts.push({ x: peg.x, y: peg.y - 8, text: '御风导流', color: '#9ae6b4', life: 0.7 });
    } else if (pinId === 'split') {
      // 聚灵阵：分裂出的分身直接斜向下落杯，不向上弹飞乱跳
      if (peg.remainingSplits > 0 && ball.splitCooldown <= 0 && this.balls.length + newlySpawned.length < MAX_ACTIVE_BALLS) {
        peg.remainingSplits -= 1;
        ball.splitCooldown = 0.35;
        const clone = {
          ...ball,
          id: ++this.dropIndex,
          x: ball.x + (nx >= 0 ? -11 : 11),
          y: ball.y + 2,
          vx: -ball.vx * 0.75 + (nx >= 0 ? -75 : 75),
          vy: Math.max(60, Math.abs(ball.vy) * 0.65),
          splitCooldown: 0.45,
          springCooldown: 0.25,
          springHits: ball.springHits,
          hitCooldowns: { [peg.index]: 0.25 },
          age: Math.min(ball.age, 1.0),
          trail: []
        };
        newlySpawned.push(clone);
        this._spawnParticles(peg.x, peg.y, '#b794f4', 10);
        this.floatingTexts.push({ x: peg.x, y: peg.y - 10, text: '聚灵化双！', color: '#d6bcfa', life: 0.75 });
      }
    } else if (pinId === 'power') {
      ball.atkMul = Math.min(3.2, ball.atkMul + stats.value);
      this._spawnParticles(peg.x, peg.y, '#f6ad55', 7);
      this.floatingTexts.push({
        x: peg.x,
        y: peg.y - 8,
        text: `剑意+${Math.round(stats.value * 100)}%`,
        color: '#fbd38d',
        life: 0.75
      });
    } else if (pinId === 'shield') {
      ball.hpMul = Math.min(3.5, ball.hpMul + stats.value);
      this._spawnParticles(peg.x, peg.y, '#63b3ed', 7);
      this.floatingTexts.push({
        x: peg.x,
        y: peg.y - 8,
        text: `金钟+${Math.round(stats.value * 100)}%`,
        color: '#90cdf4',
        life: 0.75
      });
    }
  }

  _spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 80) this.particles.shift();
      const angle = this.rng() * Math.PI * 2;
      const spd = 30 + this.rng() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 16,
        size: 2 + this.rng() * 2.2,
        color,
        life: 0.32 + this.rng() * 0.32,
        maxLife: 0.64
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 150 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 26 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}

module.exports = {
  PegBoardPhysics,
  BOARD_W,
  BOARD_H,
  BOARD_TOP,
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  CUP_TOP,
  CUP_COUNT,
  FIXED_DT,
  formatCupMult
};
