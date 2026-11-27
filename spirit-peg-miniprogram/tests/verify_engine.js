/**
 * 聚灵弹阵 - 核心引擎与配置自动化仿真测试
 * 运行方式：node tests/verify_engine.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const storage = require('../services/storage');
const share = require('../services/share');
const { GameController } = require('../engine/controller');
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

function simulateRun(mode, extraOpts) {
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

  // 放置全部 3 枚符箓到棋盘中上部阵眼
  const targetPegs = [4, 9, 14];
  targetPegs.forEach((pegIdx) => {
    const peg = ctrl.physics.pegs[pegIdx];
    if (peg && !peg.locked) {
      ctrl.handleCanvasTap(peg.x, peg.y, 360, 540);
    }
  });

  assert.strictEqual(ctrl.startDrop(), true);

  // 最多仿真 120 秒（两波次含顿悟选卡 + 自动开神通）
  for (let step = 0; step < 120 * 60; step++) {
    ctrl.update(1 / 60);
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
  return finalSummary;
}

function testDeterminismAndGameplay() {
  // 1. 验证每日天劫物理 + 战斗 100% 确定性
  const runA = simulateRun('daily', { dateKey: '2026-11-26' });
  const runB = simulateRun('daily', { dateKey: '2026-11-26' });
  assert.strictEqual(runA.score, runB.score, '同日期同摆法得分必须完全一致');
  assert.strictEqual(runA.summonedTotal, runB.summonedTotal, '同日期同摆法召唤总数必须完全一致');
  assert.strictEqual(runA.totalDamage, runB.totalDamage, '同日期同摆法总伤害必须完全一致');
  console.log(`✓ 每日天劫确定性验证通过（得分 ${runA.score}，召唤 ${runA.summonedTotal} 修士，最高 ${runA.maxCupHit}×）`);

  // 2. 验证主线第 1 关新手必能爽快通关
  const stage1 = simulateRun('campaign', { stageId: 1 });
  assert.strictEqual(stage1.victory, true, '第 1 关新手关卡应可顺利通关');
  console.log(`✓ 主线第 1 关试炼通关验证通过（${stage1.stars} 星，输出 ${stage1.totalDamage}）`);

  // 3. 验证特殊 Boss 干扰关卡（第 5 关震盘、第 10 关冰封、第 15 关黑洞）均无崩溃并正常结算
  [5, 10, 15].forEach((sid) => {
    const res = simulateRun('campaign', { stageId: sid });
    assert.ok(res.summonedTotal > 0, `第 ${sid} 关应正常落球召唤`);
    console.log(`✓ 第 ${sid} 关（${res.title}）仿真稳定结算（召唤 ${res.summonedTotal}，输出 ${res.totalDamage}）`);
  });

  // 4. 验证全部 15 关与连续 7 天每日天劫生成无报错
  assert.strictEqual(LEVELS.length, 15);
  for (let d = 1; d <= 7; d++) {
    const daily = getDailyChallenge(`2026-12-0${d}`);
    assert.strictEqual(daily.balls.length, 8);
    assert.strictEqual(daily.pins.length, 3);
    assert.strictEqual(daily.captainIds.length, 3);
  }
  console.log('✓ 15 关主线配置与 7 日每日天劫生成校验通过');
}

async function testRewardedVideoAdFlows() {
  const adService = require('../services/ad');

  // 1. 广告位合法性判断
  assert.strictEqual(adService.isRealAdUnitId('adunit-placeholder-rewarded'), false);
  assert.strictEqual(adService.isRealAdUnitId('adunit-1234567890abcdef'), true);

  // 2. 宗门修炼灵石补给：每日最多 3 次
  storage.resetProfileForTest();
  for (let i = 0; i < 3; i++) {
    const adRes = await adService.showRewardedVideo('upgrade_stones', '灵石补给');
    assert.strictEqual(adRes.rewarded, true);
    const claim = storage.claimAdStoneSupply();
    assert.strictEqual(claim.ok, true);
  }
  assert.strictEqual(storage.claimAdStoneSupply().ok, false);

  // 3. 每日天劫：排位用完后看广告解锁 +1 次，且每日仅限 1 次额外次数
  const dateKey = '2026-11-26';
  storage.recordDailyResult(dateKey, 20000, true, [], 'xuanyue');
  assert.strictEqual(storage.getDailyRecord(null, dateKey).rankedUsed, true);
  const adRankRes = await adService.showRewardedVideo('daily_extra_rank', '额外排位');
  assert.strictEqual(adRankRes.rewarded, true);
  const grant = storage.grantDailyExtraRankedChance(dateKey);
  assert.strictEqual(grant.ok, true);
  assert.strictEqual(grant.record.rankedUsed, false);
  assert.strictEqual(storage.grantDailyExtraRankedChance(dateKey).ok, false);

  // 4. 主线布阵广告增援符箓（仅主线可用，每局限 1 次；每日天劫禁用）
  const p = storage.getProfile();
  const campCtrl = new GameController({ mode: 'campaign', stageId: 1, profile: p });
  assert.strictEqual(campCtrl.getUISnapshot().canClaimAdPin, true);
  assert.strictEqual(campCtrl.grantAdBonusPin('split'), true);
  assert.strictEqual(campCtrl.handPins.length, 4);
  assert.strictEqual(campCtrl.grantAdBonusPin('split'), false);

  const dailyCtrl = new GameController({ mode: 'daily', dateKey, profile: p });
  assert.strictEqual(dailyCtrl.getUISnapshot().canClaimAdPin, false);
  assert.strictEqual(dailyCtrl.grantAdBonusPin('split'), false);

  console.log('✓ 激励视频广告 4 大奖励闭环与防刷限额验证通过');
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  checkAllJsonFiles(rootDir);
  testStorageAndProgression();
  testShareCodec();
  testDeterminismAndGameplay();
  await testRewardedVideoAdFlows();
  console.log('\n🎉 全部核心模块自动化验证通过！');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
