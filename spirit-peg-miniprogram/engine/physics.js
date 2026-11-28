/**
 * 八卦聚灵盘 - 固定步长 2D 确定性物理引擎
 * 逻辑坐标系：宽 360，钉板区 Y 范围 [206, 536]
 * 纯 JS 实现，零 wx 依赖，跨端一致
 */

const { createPRNG } = require('./prng');
const { PLAYER_UNITS } = require('../data/units');
const { SPECIAL_PINS, getPinStats } = require('../data/pins');

const LOGICAL_WIDTH = 360;
const LOGICAL_HEIGHT = 560;
const BOARD_TOP = 224;
const BOARD_BOTTOM = 536;
const BOARD_LEFT = 16;
const BOARD_RIGHT = 344;
const CUP_TOP = 492;
const CUP_COUNT = 7;

const FIXED_DT = 1 / 60;
const SUBSTEPS = 2;
const BASE_GRAVITY = 640;
const BALL_RADIUS = 7.5;
const PEG_RADIUS = 6.2;
const SPECIAL_PEG_RADIUS = 10.5;
const MAX_ACTIVE_BALLS = 28;

class PegBoardPhysics {
  constructor(options) {
    this.seed = options.seed || 12345;
    this.rng = createPRNG(this.seed);
    this.cups = (options.cups || [20, 5, 2, 1, 2, 5, 20]).slice();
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
    const rows = 7;
    const startY = BOARD_TOP + 62;
    const endY = CUP_TOP - 24;
    const rowSpacing = (endY - startY) / (rows - 1);
    const colSpacing = 40;
    const centerX = LOGICAL_WIDTH / 2;

    let idCounter = 0;
    for (let r = 0; r < rows; r++) {
      // 交错布局：从 3 颗扩散到满宽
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
        x: LOGICAL_WIDTH / 2,
        y: BOARD_TOP + 165,
        radius: 17,
        pullRadius: 68
      };
    }
  }

  /**
   * 顿悟强化：提升两翼灵泉倍率
   */
  applyEdgeCupBoost(multiplier) {
    this.cups[0] = Math.round(this.cups[0] * multiplier);
    this.cups[CUP_COUNT - 1] = Math.round(this.cups[CUP_COUNT - 1] * multiplier);
  }

  /**
   * 放置或移除阵眼符箓
   */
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

  /**
   * 点击画布逻辑坐标，查找最近的有效阵眼
   */
  findPegAt(x, y, maxDist = 22) {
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

  /**
   * 新一轮落球前重置已被炸毁的普通钉/恢复状态（保留未触发或已放置的特殊钉）
   */
  prepareRound(roundSeed) {
    this.rng = createPRNG(roundSeed || this.seed);
    this.balls = [];
    this.ballQueue = [];
    this.isDropping = false;
    this.dropFinished = false;
    this.dropTimer = 0;
    this.dropIndex = 0;
    this.quakeTimer = 0;

    // 重置被炸毁的普通钉，但保留玩家已摆好的特殊钉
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
    this.dropTimer = 0.05;
    this.dropIndex = 0;
  }

  _spawnNextBall() {
    if (this.ballQueue.length === 0) return;
    const unitId = this.ballQueue.shift();
    this.droppedBallsCount += 1;
    const unitCfg = PLAYER_UNITS[unitId] || PLAYER_UNITS.sword;
    const jitter = (this.rng() - 0.5) * 14;
    const vx = (this.rng() - 0.5) * 28;
    this.balls.push({
      id: ++this.dropIndex,
      unitId,
      color: unitCfg.ballColor,
      accent: unitCfg.accent,
      label: unitCfg.shortName,
      x: LOGICAL_WIDTH / 2 + jitter,
      y: BOARD_TOP + 34,
      vx,
      vy: 34,
      radius: BALL_RADIUS,
      atkMul: 1.0,
      hpMul: 1.0,
      splashBonus: false,
      splitCooldown: 0,
      stuckTime: 0,
      trail: []
    });
  }

  step(dt) {
    // 更新视觉计时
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

    // 依次放球
    if (this.ballQueue.length > 0) {
      this.dropTimer -= dt;
      if (this.dropTimer <= 0) {
        this._spawnNextBall();
        this.dropTimer = 0.22;
      }
    }

    // 妖熊震盘效果
    let quakeImpulse = 0;
    if (this.hazard && this.hazard.type === 'quake') {
      this.quakeTimer += dt;
      if (this.quakeTimer >= 1.1) {
        this.quakeTimer = 0;
        quakeImpulse = (this.rng() - 0.5) * 90;
        this.floatingTexts.push({
          x: LOGICAL_WIDTH / 2,
          y: BOARD_TOP + 34,
          text: '震盘！',
          color: '#feb2b2',
          life: 0.7
        });
      }
    }

    const subDt = dt / SUBSTEPS;
    const gravity = this.hazard && this.hazard.type === 'low_gravity'
      ? BASE_GRAVITY * 0.54
      : BASE_GRAVITY;
    const windAccel = this.hazard && this.hazard.type === 'wind'
      ? (this.hazard.strength || 65)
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

  _physicsSubstep(dt, gravity, windAccel, quakeImpulse) {
    const cupWidth = (BOARD_RIGHT - BOARD_LEFT) / CUP_COUNT;
    const newlySpawned = [];

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.splitCooldown > 0) b.splitCooldown -= dt;

      // 拖尾采样
      if (b.trail.length === 0 || Math.hypot(b.x - b.trail[b.trail.length - 1].x, b.y - b.trail[b.trail.length - 1].y) > 4) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();
      }

      // 外力
      b.vy += gravity * dt;
      b.vx += windAccel * dt + quakeImpulse;

      // 噬灵黑洞引力与吞噬
      if (this.vortexPos) {
        const dx = this.vortexPos.x - b.x;
        const dy = this.vortexPos.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < this.vortexPos.radius + b.radius * 0.4) {
          // 灵珠被黑洞吞噬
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
          const pull = (1 - dist / this.vortexPos.pullRadius) * 420;
          b.vx += (dx / dist) * pull * dt;
          b.vy += (dy / dist) * pull * dt;
        }
      }

      // 空气微阻尼与限速
      b.vx *= 0.998;
      b.vy *= 0.999;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 620) {
        b.vx = (b.vx / speed) * 620;
        b.vy = (b.vy / speed) * 620;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // 防卡死保底
      if (speed < 18) {
        b.stuckTime += dt;
        if (b.stuckTime > 0.45) {
          b.vx += (this.rng() > 0.5 ? 1 : -1) * 85;
          b.vy += 40;
          b.stuckTime = 0;
        }
      } else {
        b.stuckTime = 0;
      }

      // 左右墙壁反弹
      if (b.x - b.radius < BOARD_LEFT) {
        b.x = BOARD_LEFT + b.radius;
        b.vx = Math.abs(b.vx) * 0.72 + 12;
      } else if (b.x + b.radius > BOARD_RIGHT) {
        b.x = BOARD_RIGHT - b.radius;
        b.vx = -Math.abs(b.vx) * 0.72 - 12;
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
          // 分离穿透
          const overlap = minDist - dist;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const restitution = peg.specialPinId === 'spring' ? 1.15 : 0.62;
            b.vx -= (1 + restitution) * vn * nx;
            b.vy -= (1 + restitution) * vn * ny;
            // 微弱确定性切向偏移，保证下落分布自然灵动
            b.vx += (this.rng() - 0.5) * 26;
          }

          peg.hitFlash = 1.0;
          this._handlePegSpecial(peg, b, nx, ny, newlySpawned);
        }
      }

      // 杯口隔板碰撞（Y > CUP_TOP）
      if (b.y + b.radius > CUP_TOP) {
        for (let k = 1; k < CUP_COUNT; k++) {
          const wallX = BOARD_LEFT + k * cupWidth;
          const distToWall = Math.abs(b.x - wallX);
          if (distToWall < b.radius + 2) {
            if (b.x < wallX) {
              b.x = wallX - b.radius - 2;
              b.vx = -Math.abs(b.vx) * 0.55;
            } else {
              b.x = wallX + b.radius + 2;
              b.vx = Math.abs(b.vx) * 0.55;
            }
          }
        }
      }

      // 落入杯口结算
      if (b.y >= BOARD_BOTTOM - 10) {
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
            mult = Math.max(1, Math.round(mult * 0.35));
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
        this._spawnParticles(cupCenterX, CUP_TOP + 12, mult >= 10 ? '#fbd38d' : b.color, mult >= 10 ? 16 : 8);
        this.floatingTexts.push({
          x: cupCenterX,
          y: CUP_TOP - 4,
          text: `${b.label} ×${mult}`,
          color: mult >= 10 ? '#fbd38d' : '#81e6d9',
          life: 1.15
        });

        this.onBallEnterCup(b, cupIdx, mult);
        this.balls.splice(i, 1);
      }
    }

    // 合并分裂出的新灵珠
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
      // 引雷符：首颗球触发，震碎周围普通钉子，破除最近冰封，并加雷伤
      peg.destroyed = true;
      peg.specialPinId = null;
      ball.atkMul += stats.value;
      ball.splashBonus = true;

      for (let k = 0; k < this.pegs.length; k++) {
        const other = this.pegs[k];
        if (other !== peg && !other.locked && !other.specialPinId && !other.destroyed) {
          const d = Math.hypot(other.x - peg.x, other.y - peg.y);
          if (d <= 58) {
            other.destroyed = true;
            this._spawnParticles(other.x, other.y, '#fc8181', 5);
          }
        }
      }
      // 破冰特效：若存在冰封杯口，直接震碎一个冰封
      for (let c = 0; c < CUP_COUNT; c++) {
        if (this.cupFrozen[c]) {
          this.cupFrozen[c] = false;
          this.cupFrozenHits[c] = 0;
          break;
        }
      }
      ball.vx += (ball.x >= LOGICAL_WIDTH / 2 ? 1 : -1) * 145;
      ball.vy = -120;
      this._spawnParticles(peg.x, peg.y, '#fc8181', 18);
      this.floatingTexts.push({ x: peg.x, y: peg.y - 10, text: '天雷破阵！', color: '#feb2b2', life: 1.0 });
    } else if (pinId === 'spring') {
      // 御风阵：强力弹向两翼高倍区
      const sideDir = ball.x >= LOGICAL_WIDTH / 2 ? 1 : -1;
      const boost = stats.value;
      ball.vx = sideDir * (165 * boost) + nx * 60;
      ball.vy = -Math.max(150, Math.abs(ball.vy) * 0.75 * boost);
      this._spawnParticles(peg.x, peg.y, '#68d391', 10);
      this.floatingTexts.push({ x: peg.x, y: peg.y - 8, text: '御风弹射', color: '#9ae6b4', life: 0.75 });
    } else if (pinId === 'split') {
      // 聚灵阵：一化为二
      if (peg.remainingSplits > 0 && ball.splitCooldown <= 0 && this.balls.length + newlySpawned.length < MAX_ACTIVE_BALLS) {
        peg.remainingSplits -= 1;
        ball.splitCooldown = 0.25;
        const clone = {
          ...ball,
          id: ++this.dropIndex,
          x: ball.x + (nx >= 0 ? -10 : 10),
          y: ball.y - 2,
          vx: -ball.vx * 0.9 + (nx >= 0 ? -70 : 70),
          vy: Math.min(ball.vy, -75),
          splitCooldown: 0.35,
          trail: []
        };
        newlySpawned.push(clone);
        this._spawnParticles(peg.x, peg.y, '#b794f4', 12);
        this.floatingTexts.push({ x: peg.x, y: peg.y - 10, text: '聚灵化双！', color: '#d6bcfa', life: 0.85 });
      }
    } else if (pinId === 'power') {
      ball.atkMul = Math.min(3.5, ball.atkMul + stats.value);
      this._spawnParticles(peg.x, peg.y, '#f6ad55', 8);
      this.floatingTexts.push({
        x: peg.x,
        y: peg.y - 8,
        text: `剑意+${Math.round(stats.value * 100)}%`,
        color: '#fbd38d',
        life: 0.75
      });
    } else if (pinId === 'shield') {
      ball.hpMul = Math.min(4.0, ball.hpMul + stats.value);
      this._spawnParticles(peg.x, peg.y, '#63b3ed', 8);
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
      if (this.particles.length > 90) this.particles.shift();
      const angle = this.rng() * Math.PI * 2;
      const spd = 35 + this.rng() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        size: 2 + this.rng() * 2.5,
        color,
        life: 0.35 + this.rng() * 0.35,
        maxLife: 0.7
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}

module.exports = {
  PegBoardPhysics,
  LOGICAL_WIDTH,
  LOGICAL_HEIGHT,
  BOARD_TOP,
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  CUP_TOP,
  CUP_COUNT,
  FIXED_DT
};
