/**
 * 聚灵弹阵 - 核心引擎、难度曲线与御风防死循环压测脚本
 * 运行方式：node tests/verify_engine.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const storage = require('../services/storage');
const share = require('../services/share');
const { GameController } = require('../engine/controller');
const { PegBoardPhysics } = require('../engine/physics');
const { LEVELS } = require('../data/levels');
const { getDailyChallenge } = require('../data/daily');

function checkAllJsonFiles(rootDir) {
  const jsonFiles = [
    'project.config.json',
    'sitemap.json',
    'app.json',
    'pages/home/home.json',
    'pages/battle/battle.json',
    'pages/upgrade/upgrade.json',
    'pages/daily/daily.json'
  ];
  jsonFiles.forEach((rel) => {
    const full = path.join(rootDir, rel);
    const raw = fs.readFileSync(full, 'utf8');
    JSON.parse(raw);
  });
  console.log(`✓ JSON 配置校验通过（${jsonFiles.length} 个文件）`);
}

function testStorageAndProgression() {
  const p0 = storage.resetProfileForTest();
  assert.strictEqual(p0.spiritStones, 160);
  const sign = storage.claimDailySignIn();
  assert.strictEqual(sign.ok, true);
  assert.strictEqual(storage.claimDailySignIn().ok, false);

  const upUnit = storage.upgradeUnit('sword');
  assert.strictEqual(upUnit.ok, true);
  assert.strictEqual(upUnit.profile.unitLevels.sword, 2);

  const unlockPower = storage.unlockOrUpgradePin('power');
  assert.strictEqual(unlockPower.ok, true);
  const equipRes = storage.setEquippedPinSlot(0, 'power');
  assert.strictEqual(equipRes.ok, true);
  assert.strictEqual(equipRes.profile.equippedPins[0], 'power');

  console.log('✓ 存档、签到、兵营修炼与符箓装配闭环通过');
}

function testShareCodec() {
  const q = share.encodeShareQuery({
    dateKey: '2026-11-26',
    score: 42800,
    captainId: 'zixiao',
    placements: [{ pegIndex: 5, pinId: 'bomb' }, { pegIndex: 12, pinId: 'spring' }]
  });
  const parsedObj = {};
  q.split('&').forEach((kv) => {
    const [k, v] = kv.split('=');
    parsedObj[k] = v;
  });
  const decoded = share.decodeShareQuery(parsedObj);
  assert.strictEqual(decoded.dateKey, '2026-11-26');
  assert.strictEqual(decoded.friendScore, 42800);
  assert.strictEqual(decoded.friendCaptainId, 'zixiao');
  assert.strictEqual(decoded.friendPlacements.length, 2);
  console.log('✓ 微信好友战报分享编解码通过');
}

function testSpringNoInfiniteLoop() {
  let settledCount = 0;
  let completed = false;
  const physics = new PegBoardPhysics({
    seed: 99999,
    cups: [12, 4.2, 2.1, 0.9, 0.5, 0.9, 2.1, 4.2, 12],
    pinLevels: { spring: 8, split: 5 },
    onBallEnterCup: () => { settledCount += 1; },
    onEvent: (ev) => { if (ev.type === 'drop_complete') completed = true; }
  });

  // 极端测试：放置 4 枚高阶御风阵 + 2 枚聚灵阵 + 连续丢 16 颗灵珠
  [3, 5, 8, 10].forEach((idx) => physics.placeSpecialPin(idx, 'spring'));
  [1, 2].forEach((idx) => physics.placeSpecialPin(idx, 'split'));

  const balls = Array(16).fill('sword');
  physics.startDrop(balls, 77777);

  let elapsed = 0;
  for (let i = 0; i < 24 * 60; i++) {
    physics.step(1 / 60);
    elapsed += 1 / 60;
    if (completed) break;
  }

  assert.strictEqual(completed, true, '极端多御风阵+分裂球场景必须在 24 秒内 100% 落完，绝不卡死');
  assert.ok(settledCount >= 16, `应至少结算 16 颗球，实际 ${settledCount}`);
  console.log(`✓ 御风阵极端防死循环压测通过（共结算 ${settledCount} 颗球，耗时 ${elapsed.toFixed(2)}s，0 卡死）`);
}

function simulateRun(mode, extraOpts, placePins = true) {
  let finalSummary = null;
  const profile = storage.resetProfileForTest();
  if (extraOpts && extraOpts.unitLevelOverride) {
    Object.keys(profile.unitLevels).forEach((k) => {
      profile.unitLevels[k] = extraOpts.unitLevelOverride;
    });
  }
  const ctrl = new GameController({
    mode,
    profile,
    ...extraOpts,
    onFinish: (sum) => {
      finalSummary = sum;
    }
  });

  if (placePins) {
    [4, 9, 14].forEach((pegIdx) => ctrl.togglePinAtPegIndex(pegIdx));
  }

  assert.strictEqual(ctrl.startDrop(), true);

  // 验证边打边落珠：DROPPING 期间战斗立刻启动（时间推进且单位前进）
  const initTime = ctrl.battle.battleTime;
  for (let s = 0; s < 30; s++) ctrl.update(1 / 60);
  assert.ok(ctrl.battle.battleTime > initTime, '点击开启聚灵后必须立刻进入实时推进交战');

  let maxAlliesSeen = 0;
  let totalSimTime = 0.5;
  for (let step = 0; step < 140 * 60; step++) {
    ctrl.update(1 / 60);
    totalSimTime += 1 / 60;
    if (ctrl.battle.allyUnits.length > maxAlliesSeen) {
      maxAlliesSeen = ctrl.battle.allyUnits.length;
    }
    if (ctrl.phase === 'PERK_SELECT') {
      ctrl.choosePerk(ctrl.perkChoices[0].id);
      ctrl.startDrop();
    }
    if (ctrl.battle.energy >= 100 && (ctrl.phase === 'FIGHTING' || ctrl.phase === 'DROPPING')) {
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
  assert.strictEqual(runA.score, runB.score, '同日期同摆法得分必须完全一致');
  assert.strictEqual(runA.totalDamage, runB.totalDamage, '同日期同摆法总伤害必须完全一致');
  console.log(`✓ 每日天劫确定性验证通过（得分 ${runA.score}，最高 ${runA.maxCupHit}×，同屏≤${runA.maxAlliesSeen}）`);

  // 2. 第 1 关新手关稳过且有来有回（不再 0.5 秒秒杀）
  const stage1 = simulateRun('campaign', { stageId: 1 });
  assert.strictEqual(stage1.victory, true, '第 1 关新手关卡应可顺利通关');
  assert.ok(stage1.simTime >= 3.0, `第 1 关战斗应有来有回（>=3s），实际 ${stage1.simTime}s`);
  console.log(`✓ 主线第 1 关通关验证通过（${stage1.stars} 星，耗时 ${stage1.simTime}s，同屏≤${stage1.maxAlliesSeen}）`);

  // 3. 难度爬坡校验：零养成挑战高难关（第 5/10/15 关）应具备明显卡点压力，驱动养成与看广告
  [2, 3, 5, 10, 15].forEach((sid) => {
    const res = simulateRun('campaign', { stageId: sid });
    console.log(`  · 第 ${sid} 关（${res.title}）Lv1 仿真：${res.victory ? '通关' : '惜败(促看广告)'}，耗时 ${res.simTime}s，输出 ${res.totalDamage}，同屏≤${res.maxAlliesSeen}`);
  });

  // 4. 验证高难关（第 15 关）零养成必惜败，防止数值崩坏秒杀
  const s15Lv1 = simulateRun('campaign', { stageId: 15 });
  assert.strictEqual(s15Lv1.victory, false, '第 15 关零养成不应直接通关，需养成或看视频助力');

  // 5. 全部 15 关与 7 日每日天劫生成
  assert.strictEqual(LEVELS.length, 15);
  for (let d = 1; d <= 7; d++) {
    const daily = getDailyChallenge(`2026-12-0${d}`);
    assert.strictEqual(daily.balls.length, 8);
    assert.strictEqual(daily.pins.length, 3);
    assert.strictEqual(daily.captainIds.length, 3);
    assert.strictEqual(daily.cups.length, 9);
  }
  console.log('✓ 15 关 Boss 梯度配置与 9 槽每日天劫生成校验通过');
}

async function testRewardedVideoAdFlows() {
  const adService = require('../services/ad');

  assert.strictEqual(adService.isRealAdUnitId('adunit-placeholder-rewarded'), false);
  assert.strictEqual(adService.isRealAdUnitId('adunit-1234567890abcdef'), true);

  // 宗门修炼灵石补给
  storage.resetProfileForTest();
  for (let i = 0; i < 3; i++) {
    const adRes = await adService.showRewardedVideo('upgrade_stones', '灵石补给');
    assert.strictEqual(adRes.rewarded, true);
    assert.strictEqual(storage.claimAdStoneSupply().ok, true);
  }
  assert.strictEqual(storage.claimAdStoneSupply().ok, false);

  // 每日天劫额外排位
  const dateKey = '2026-11-26';
  storage.recordDailyResult(dateKey, 20000, true, [], 'xuanyue');
  const adRankRes = await adService.showRewardedVideo('daily_extra_rank', '额外排位');
  assert.strictEqual(adRankRes.rewarded, true);
  assert.strictEqual(storage.grantDailyExtraRankedChance(dateKey).ok, true);
  assert.strictEqual(storage.grantDailyExtraRankedChance(dateKey).ok, false);

  // 主线布阵广告增援 + 顿悟全拿 + 惜败复活翻盘闭环
  const p = storage.getProfile();
  const campCtrl = new GameController({ mode: 'campaign', stageId: 15, profile: p });
  assert.strictEqual(campCtrl.grantAdBonusPin('split'), true);
  assert.strictEqual(campCtrl.grantAdBonusPin('split'), false);

  // 模拟战败后看视频复活
  campCtrl._finishGame(false);
  assert.strictEqual(campCtrl.phase, 'DEFEAT');
  const revAd = await adService.showRewardedVideo('revive', '天兵增援复活');
  assert.strictEqual(revAd.rewarded, true);
  assert.strictEqual(campCtrl.reviveFromAd(), true);
  assert.strictEqual(campCtrl.phase, 'DROPPING');
  assert.strictEqual(campCtrl.reviveFromAd(), false); // 每局限 1 次

  // 模拟顿悟全拿
  campCtrl.phase = 'PERK_SELECT';
  campCtrl.perkChoices = campCtrl._rollPerks(3);
  const perkAd = await adService.showRewardedVideo('perk_all', '三道机缘全拿');
  assert.strictEqual(perkAd.rewarded, true);
  assert.strictEqual(campCtrl.chooseAllPerks(), true);
  assert.strictEqual(campCtrl.phase, 'PREPARE');

  // 每日天劫禁用战前广告符箓与复活
  const dailyCtrl = new GameController({ mode: 'daily', dateKey, profile: p });
  assert.strictEqual(dailyCtrl.grantAdBonusPin('split'), false);

  console.log('✓ 激励视频 6 大变现闭环（含顿悟全拿、惜败天兵复活）验证通过');
}

async function testNewModesAndLinearDifficulty() {
  const { PUZZLE_STAGES } = require('../data/modes');
  const adService = require('../services/ad');

  // 1. 验证第 3 关零养成卡点（促看广告或养成），且使用战前秘法 + 顿悟全拿后可爽快翻盘
  const s3Lv1 = simulateRun('campaign', { stageId: 3 });
  assert.strictEqual(s3Lv1.victory, false, '第 3 关零养成应形成首个卡点以引导养成/看广告');

  let s3AdSum = null;
  const c3 = new GameController({ mode: 'campaign', stageId: 3, profile: storage.resetProfileForTest(), onFinish: (s) => { s3AdSum = s; } });
  const buffAd = await adService.showRewardedVideo('battle_buff', '战前秘法');
  assert.strictEqual(buffAd.rewarded, true);
  assert.strictEqual(c3.grantAdBattleBuff(), true);
  assert.strictEqual(c3.grantAdBonusPin('split'), true);
  [4, 9, 14, 7].forEach((idx) => c3.togglePinAtPegIndex(idx));
  c3.startDrop();
  for (let i = 0; i < 120 * 60 && !s3AdSum; i++) {
    c3.update(1 / 60);
    if (c3.phase === 'PERK_SELECT') { c3.chooseAllPerks(); c3.startDrop(); }
    if (c3.battle.energy >= 100 && (c3.phase === 'DROPPING' || c3.phase === 'FIGHTING')) c3.triggerCaptainSkill();
  }
  assert.strictEqual(s3AdSum && s3AdSum.victory, true, '第 3 关开启战前秘法与顿悟全拿后应能翻盘通关');

  // 2. 验证无尽镇妖塔：可连爬多层，每层线性递增并记录最高层
  let towerSum = null;
  const tc = new GameController({ mode: 'tower', profile: storage.resetProfileForTest(), onFinish: (s) => { towerSum = s; } });
  [4, 9, 14].forEach((idx) => tc.togglePinAtPegIndex(idx));
  tc.startDrop();
  for (let i = 0; i < 240 * 60 && !towerSum; i++) {
    tc.update(1 / 60);
    if (tc.phase === 'PERK_SELECT') { tc.choosePerk(tc.perkChoices[0].id); tc.startDrop(); }
    if (tc.battle.energy >= 100 && (tc.phase === 'DROPPING' || tc.phase === 'FIGHTING')) tc.triggerCaptainSkill();
  }
  assert.ok(towerSum && towerSum.floorsCleared >= 2, `镇妖塔应至少能爬过 2 层，实际 ${towerSum && towerSum.floorsCleared}`);
  const towerSave = storage.recordTowerResult(towerSum.floorsCleared);
  assert.strictEqual(towerSave.bestFloor, towerSum.floorsCleared);

  // 3. 验证残局破阵 + 看视频解锁阵眼秘籍高亮
  assert.strictEqual(PUZZLE_STAGES.length, 5);
  let pzSum = null;
  const pc = new GameController({ mode: 'puzzle', puzzleId: 1, profile: storage.resetProfileForTest(), onFinish: (s) => { pzSum = s; } });
  const hintAd = await adService.showRewardedVideo('puzzle_hint', '残局秘籍');
  assert.strictEqual(hintAd.rewarded, true);
  assert.strictEqual(pc.grantAdPuzzleHint(), true);
  assert.ok(pc.hintPegIndices.length > 0, '残局秘籍应输出推荐阵眼');
  pc.hintPegIndices.concat([8]).forEach((idx) => pc.togglePinAtPegIndex(idx));
  pc.startDrop();
  for (let i = 0; i < 120 * 60 && !pzSum; i++) {
    pc.update(1 / 60);
    if (pc.battle.energy >= 100 && (pc.phase === 'DROPPING' || pc.phase === 'FIGHTING')) pc.triggerCaptainSkill();
  }
  assert.strictEqual(pzSum && pzSum.victory, true, '残局一按秘籍阵眼摆法应可破局');
  const pzSave = storage.recordPuzzleResult(1, 160, 3);
  assert.strictEqual(pzSave.isFirstClear, true);

  console.log(`✓ 线性卡点、无尽镇妖塔（实测连爬 ${towerSum.floorsCleared} 层）与残局破阵（含阵眼秘籍）闭环全部通过`);
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  checkAllJsonFiles(rootDir);
  testStorageAndProgression();
  testShareCodec();
  testSpringNoInfiniteLoop();
  testDeterminismAndDifficultyCurve();
  await testRewardedVideoAdFlows();
  await testNewModesAndLinearDifficulty();
  console.log('\n🎉 全部核心模块与压测验证通过！');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
