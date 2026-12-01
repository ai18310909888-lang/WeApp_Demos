/**
 * 核心引擎离线验证与平衡性压测脚本（五行起卦 · 三印连携横版引擎）
 * 运行方式：node tests/verify_engine.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { BaguaDivinationEngine } = require('../engine/physics');
const { GameController } = require('../engine/controller');
const { LEVELS } = require('../data/levels');
const { PUZZLE_STAGES } = require('../data/modes');
const { getDailyChallenge } = require('../data/daily');
const storage = require('../services/storage');
const share = require('../services/share');

function checkAllJsonFiles(rootDir) {
  const jsonFiles = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.json')) jsonFiles.push(full);
    }
  }
  walk(rootDir);
  jsonFiles.forEach((fp) => {
    const raw = fs.readFileSync(fp, 'utf8');
    JSON.parse(raw);
  });
  console.log(`✓ JSON 配置校验通过（${jsonFiles.length} 个文件）`);
}

function testStorageAndProgression() {
  const p0 = storage.resetProfileForTest();
  assert.strictEqual(p0.spiritStones, 160);
  assert.strictEqual(p0.equippedPins.length, 3);

  const signRes = storage.claimDailySignIn('2026-11-26');
  assert.strictEqual(signRes.ok, true);
  assert.strictEqual(storage.claimDailySignIn('2026-11-26').ok, false);

  const upRes = storage.upgradeUnit('sword');
  assert.strictEqual(upRes.ok, true);
  assert.strictEqual(upRes.profile.unitLevels.sword, 2);

  const equipRes = storage.setEquippedPinSlot(0, 'split');
  assert.strictEqual(equipRes.ok, true);
  assert.strictEqual(equipRes.profile.equippedPins[0], 'split');
  console.log('✓ 存档、签到、兵营修炼与令符装配闭环通过');
}

function testShareCodec() {
  const query = share.encodeShareQuery({
    dateKey: '2026-11-26',
    score: 42800,
    captainId: 'zixiao',
    placements: [{ pegIndex: 4, pinId: 'split' }, { pegIndex: 8, pinId: 'spring' }]
  });
  const parsedObj = {};
  query.split('&').forEach((pair) => {
    const [k, v] = pair.split('=');
    parsedObj[k] = v;
  });
  const decoded = share.decodeShareQuery(parsedObj);
  assert.strictEqual(decoded.dateKey, '2026-11-26');
  assert.strictEqual(decoded.friendScore, 42800);
  assert.strictEqual(decoded.friendCaptainId, 'zixiao');
  assert.strictEqual(decoded.friendPlacements.length, 2);
  console.log('✓ 微信好友战报分享编解码通过');
}

function testDivinationEngineAndCombos() {
  let settled = 0;
  let sawTriple = false;
  const eng = new BaguaDivinationEngine({
    seed: 20261201,
    pool: ['sword', 'archer', 'golem', 'thunder', 'elixir'],
    pinLevels: { split: 3, power: 2, spring: 2, bomb: 2, shield: 2 },
    onDivinationSettle: (res) => {
      settled += 1;
      if (res.comboType === 'triple') sawTriple = true;
    }
  });

  // 1. 锁印与解锁
  assert.strictEqual(eng.toggleLock(0), true);
  assert.strictEqual(eng.slots[0].locked, true);
  assert.strictEqual(eng.toggleLock(1), true);
  assert.strictEqual(eng.toggleLock(2), false, '最多同时锁定 2 枚仙印');

  // 2. 连续起卦与天命必三连
  assert.strictEqual(eng.castDivination({ activePins: ['spring', 'power'] }), true);
  for (let i = 0; i < 60; i++) eng.step(1 / 60, true);
  assert.strictEqual(settled, 1);

  assert.strictEqual(eng.castDivination({ forceTriple: true, activePins: ['split', 'bomb', 'shield'] }), true);
  for (let i = 0; i < 60; i++) eng.step(1 / 60, true);
  assert.strictEqual(settled, 2);
  assert.strictEqual(sawTriple, true, '天命必三连应触发 triple 连携');

  // 3. 灵气自动充能校验
  const beforeC = eng.charges;
  for (let i = 0; i < 4 * 60; i++) eng.step(1 / 60, true);
  assert.ok(eng.charges > beforeC, '战斗中灵气起卦次数应自动回复');
  console.log(`✓ 五行起卦引擎（锁印/三连/5令符/自动充能）验证通过（结算 ${settled} 卦）`);
}

function simulateRun(mode, extraOpts, usePins = true) {
  let finalSummary = null;
  const profile = storage.resetProfileForTest();
  const ctrl = new GameController({
    mode,
    profile,
    ...extraOpts,
    onFinish: (sum) => {
      finalSummary = sum;
    }
  });

  if (usePins) {
    ctrl.toggleHandTalisman(0);
    ctrl.toggleHandTalisman(1);
  }
  assert.strictEqual(ctrl.castDivination(), true);

  const initTime = ctrl.battle.battleTime;
  for (let s = 0; s < 30; s++) ctrl.update(1 / 60);
  assert.ok(ctrl.battle.battleTime > initTime, '点击起卦召兵后必须立刻进入实时推进交战');

  let maxAlliesSeen = 0;
  let totalSimTime = 0.5;
  for (let step = 0; step < 140 * 60; step++) {
    ctrl.update(1 / 60);
    totalSimTime += 1 / 60;
    if (ctrl.battle.allyUnits.length > maxAlliesSeen) {
      maxAlliesSeen = ctrl.battle.allyUnits.length;
    }
    if (ctrl.phase === 'FIGHTING' && (ctrl.divination.charges > 0 || ctrl.guaranteedTripleCharges > 0) && !ctrl.divination.spinning) {
      const availPin = ctrl.handPins.findIndex((p) => !p.used);
      if (availPin >= 0) ctrl.toggleHandTalisman(availPin);
      ctrl.castDivination();
    }
    if (ctrl.phase === 'PERK_SELECT') {
      ctrl.choosePerk(ctrl.perkChoices[0].id);
      ctrl.castDivination();
    }
    if (ctrl.battle.energy >= 100 && ctrl.phase === 'FIGHTING') {
      ctrl.triggerCaptainSkill();
    }
    if (finalSummary) break;
  }

  assert.ok(finalSummary, `${mode} 模式未能在时限内结算`);
  assert.ok(maxAlliesSeen <= 12, `同屏我方单位必须精简 ≤12，实际 ${maxAlliesSeen}`);
  return { ...finalSummary, maxAlliesSeen, simTime: Number(totalSimTime.toFixed(1)) };
}

function testDeterminismAndDifficultyCurve() {
  // 1. 每日天劫确定性
  const runA = simulateRun('daily', { dateKey: '2026-11-26' });
  const runB = simulateRun('daily', { dateKey: '2026-11-26' });
  assert.strictEqual(runA.score, runB.score, '同日期同操作得分必须完全一致');
  assert.strictEqual(runA.totalDamage, runB.totalDamage, '同日期同操作总伤害必须完全一致');
  console.log(`✓ 每日天劫确定性验证通过（得分 ${runA.score}，最高 ${runA.maxCupHit}×，同屏≤${runA.maxAlliesSeen}）`);

  // 2. 第 1 关稳过且有来有回
  const stage1 = simulateRun('campaign', { stageId: 1 });
  assert.strictEqual(stage1.victory, true, '第 1 关新手关卡应可顺利通关');
  assert.ok(stage1.simTime >= 3.0, `第 1 关战斗应有来有回（>=3s），实际 ${stage1.simTime}s`);
  console.log(`✓ 主线第 1 关通关验证通过（${stage1.stars} 星，耗时 ${stage1.simTime}s，同屏≤${stage1.maxAlliesSeen}）`);

  // 3. 难度爬坡校验
  [2, 3, 5, 10, 15].forEach((sid) => {
    const res = simulateRun('campaign', { stageId: sid });
    console.log(`  · 第 ${sid} 关（${res.title}）Lv1 仿真：${res.victory ? '通关' : '惜败(促看广告)'}，耗时 ${res.simTime}s，输出 ${res.totalDamage}，同屏≤${res.maxAlliesSeen}`);
  });

  const s15Lv1 = simulateRun('campaign', { stageId: 15 });
  assert.strictEqual(s15Lv1.victory, false, '第 15 关零养成不应直接通关');
  assert.strictEqual(LEVELS.length, 15);
  console.log('✓ 15 关 Boss 梯度配置校验通过');
}

async function testRewardedVideoAdFlows() {
  const adService = require('../services/ad');

  assert.strictEqual(adService.isRealAdUnitId('adunit-placeholder-rewarded'), false);
  assert.strictEqual(adService.isRealAdUnitId('adunit-1234567890abcdef'), true);

  storage.resetProfileForTest();
  for (let i = 0; i < 3; i++) {
    const adRes = await adService.showRewardedVideo('upgrade_stones', '灵石补给');
    assert.strictEqual(adRes.rewarded, true);
    assert.strictEqual(storage.claimAdStoneSupply().ok, true);
  }
  assert.strictEqual(storage.claimAdStoneSupply().ok, false);

  const p = storage.getProfile();
  const campCtrl = new GameController({ mode: 'campaign', stageId: 15, profile: p });
  assert.strictEqual(campCtrl.grantAdGuaranteedTriple(), true);
  assert.strictEqual(campCtrl.grantAdGuaranteedTriple(), false);

  campCtrl._finishGame(false);
  assert.strictEqual(campCtrl.phase, 'DEFEAT');
  const revAd = await adService.showRewardedVideo('revive', '天兵三连复活');
  assert.strictEqual(revAd.rewarded, true);
  assert.strictEqual(campCtrl.reviveFromAd(), true);
  assert.strictEqual(campCtrl.phase, 'FIGHTING');
  assert.strictEqual(campCtrl.reviveFromAd(), false);

  campCtrl.phase = 'PERK_SELECT';
  campCtrl.perkChoices = campCtrl._rollPerks(3);
  const perkAd = await adService.showRewardedVideo('perk_all', '三道顿悟全拿');
  assert.strictEqual(perkAd.rewarded, true);
  assert.strictEqual(campCtrl.chooseAllPerks(), true);
  assert.strictEqual(campCtrl.phase, 'PREPARE');
  console.log('✓ 激励视频全场景变现闭环（必三连、攻血秘法、顿悟全拿、三连复活）验证通过');
}

async function testNewModesAndLinearDifficulty() {
  const adService = require('../services/ad');

  // 1. 第 3 关零养成惜败，开启战前秘法 + 天命必三连 + 顿悟全拿翻盘
  const s3Lv1 = simulateRun('campaign', { stageId: 3 });
  assert.strictEqual(s3Lv1.victory, false, '第 3 关零养成应形成首个卡点以引导养成/看广告');

  let s3AdSum = null;
  const c3 = new GameController({ mode: 'campaign', stageId: 3, profile: storage.resetProfileForTest(), onFinish: (s) => { s3AdSum = s; } });
  const buffAd = await adService.showRewardedVideo('battle_buff', '仙宫秘法');
  assert.strictEqual(buffAd.rewarded, true);
  assert.strictEqual(c3.grantAdBattleBuff(), true);
  assert.strictEqual(c3.grantAdGuaranteedTriple(), true);
  c3.toggleHandTalisman(0);
  c3.toggleHandTalisman(1);
  c3.toggleHandTalisman(2);
  c3.castDivination();
  for (let i = 0; i < 120 * 60 && !s3AdSum; i++) {
    c3.update(1 / 60);
    if (c3.phase === 'FIGHTING' && (c3.divination.charges > 0 || c3.guaranteedTripleCharges > 0) && !c3.divination.spinning) c3.castDivination();
    if (c3.phase === 'PERK_SELECT') { c3.chooseAllPerks(); c3.castDivination(); }
    if (c3.battle.energy >= 100 && c3.phase === 'FIGHTING') c3.triggerCaptainSkill();
  }
  assert.strictEqual(s3AdSum && s3AdSum.victory, true, '第 3 关开启战前秘法与必三连后应能翻盘通关');

  // 2. 无尽镇妖塔连爬多层
  let towerSum = null;
  const tc = new GameController({ mode: 'tower', profile: storage.resetProfileForTest(), onFinish: (s) => { towerSum = s; } });
  tc.toggleHandTalisman(0);
  tc.castDivination();
  for (let i = 0; i < 240 * 60 && !towerSum; i++) {
    tc.update(1 / 60);
    if (tc.phase === 'FIGHTING' && (tc.divination.charges > 0 || tc.guaranteedTripleCharges > 0) && !tc.divination.spinning) tc.castDivination();
    if (tc.phase === 'PERK_SELECT') { tc.choosePerk(tc.perkChoices[0].id); tc.castDivination(); }
    if (tc.battle.energy >= 100 && tc.phase === 'FIGHTING') tc.triggerCaptainSkill();
  }
  assert.ok(towerSum && towerSum.floorsCleared >= 2, `镇妖塔应至少能爬过 2 层，实际 ${towerSum && towerSum.floorsCleared}`);
  const towerSave = storage.recordTowerResult(towerSum.floorsCleared);
  assert.strictEqual(towerSave.bestFloor, towerSum.floorsCleared);

  // 3. 残局破阵 + 天机秘籍
  assert.strictEqual(PUZZLE_STAGES.length, 5);
  let pzSum = null;
  const pc = new GameController({ mode: 'puzzle', puzzleId: 1, profile: storage.resetProfileForTest(), onFinish: (s) => { pzSum = s; } });
  const hintAd = await adService.showRewardedVideo('puzzle_hint', '天机秘籍');
  assert.strictEqual(hintAd.rewarded, true);
  assert.strictEqual(pc.grantAdPuzzleHint(), true);
  pc.toggleHandTalisman(0);
  pc.toggleHandTalisman(1);
  pc.toggleHandTalisman(2);
  pc.castDivination();
  for (let i = 0; i < 120 * 60 && !pzSum; i++) {
    pc.update(1 / 60);
    if (pc.phase === 'FIGHTING' && (pc.divination.charges > 0 || pc.guaranteedTripleCharges > 0) && !pc.divination.spinning) pc.castDivination();
    if (pc.battle.energy >= 100 && pc.phase === 'FIGHTING') pc.triggerCaptainSkill();
  }
  assert.strictEqual(pzSum && pzSum.victory, true, '残局一启用天机秘籍后应可破局');
  const pzSave = storage.recordPuzzleResult(1, 160, 3);
  assert.strictEqual(pzSave.isFirstClear, true);

  console.log(`✓ 线性卡点、无尽镇妖塔（实测连爬 ${towerSum.floorsCleared} 层）与残局破阵闭环全部通过`);
}

function testImmediateDefeatOnZeroAllies() {
  let sum = null;
  const ctrl = new GameController({
    mode: 'campaign',
    stageId: 5,
    profile: storage.resetProfileForTest(),
    onFinish: (s) => { sum = s; }
  });
  ctrl.castDivination();
  for (let i = 0; i < 40; i++) ctrl.update(1 / 60);
  assert.strictEqual(ctrl.phase, 'FIGHTING');
  assert.strictEqual(ctrl.divination.spinning, false);

  // 模拟我方全部阵亡（仙门 0%），即使护阵仍有满血，下一帧也应立刻判负结束
  ctrl.battle.allyUnits = [];
  assert.strictEqual(ctrl.battle.getArmyHpStats().allyPct, 0);
  assert.ok(ctrl.battle.baseHp > 0);
  ctrl.update(1 / 60);
  assert.strictEqual(ctrl.phase, 'DEFEAT', '仙门 0% 时必须立刻结束，不得干等护阵掉血');
  assert.strictEqual(sum && sum.victory, false);
  console.log('✓ 仙门 0% 即时结束判负验证通过');
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  checkAllJsonFiles(rootDir);
  testStorageAndProgression();
  testShareCodec();
  testDivinationEngineAndCombos();
  testImmediateDefeatOnZeroAllies();
  testDeterminismAndDifficultyCurve();
  await testRewardedVideoAdFlows();
  await testNewModesAndLinearDifficulty();
  console.log('\n🎉 五行起卦三印连携 · 全部核心模块与压测验证通过！');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
