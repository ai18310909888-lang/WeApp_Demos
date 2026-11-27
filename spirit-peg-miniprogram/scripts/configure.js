/**
 * 一键配置脚本：自动写入真实 AppID 与微信流量主激励视频 adUnitId
 *
 * 用法示例：
 *   1) 仅配置真实 AppID（开发调试阶段）：
 *      node scripts/configure.js --appid=wx1234567890abcdef
 *
 *   2) 同时配置真实 AppID + 流量主激励视频广告位 + 切换正式提审模式（关闭模拟弹窗）：
 *      node scripts/configure.js --appid=wx1234567890abcdef --ad=adunit-xxxxxxxxxxxx --prod
 *
 *   3) 单独为 4 个广告位配置不同 ID（可选）：
 *      node scripts/configure.js --ad-double=adunit-xxx1 --ad-pin=adunit-xxx2 --ad-daily=adunit-xxx3 --ad-supply=adunit-xxx4 --prod
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  argv.slice(2).forEach((item) => {
    if (item === '--prod') {
      args.prod = true;
    } else if (item === '--dev') {
      args.dev = true;
    } else if (item.startsWith('--') && item.includes('=')) {
      const idx = item.indexOf('=');
      const k = item.slice(2, idx);
      const v = item.slice(idx + 1).trim();
      args[k] = v;
    }
  });
  return args;
}

function updateAppId(appid) {
  const cfgPath = path.join(ROOT, 'project.config.json');
  const json = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  json.appid = appid;
  fs.writeFileSync(cfgPath, JSON.stringify(json, null, 2) + '\n', 'utf8');
  console.log(`✓ 已写入 AppID 到 project.config.json: ${appid}`);
}

function updateAdConfig(args) {
  const adPath = path.join(ROOT, 'services/ad.js');
  let content = fs.readFileSync(adPath, 'utf8');

  const mapping = {
    double_reward: args['ad-double'] || args.ad,
    extra_pin: args['ad-pin'] || args.ad,
    daily_extra_rank: args['ad-daily'] || args.ad,
    upgrade_stones: args['ad-supply'] || args.ad
  };

  Object.keys(mapping).forEach((key) => {
    const val = mapping[key];
    if (val) {
      const re = new RegExp(`(${key}:\\s*')[^']*(')`);
      if (!re.test(content)) {
        throw new Error(`未在 services/ad.js 中找到广告位键名: ${key}`);
      }
      content = content.replace(re, `$1${val}$2`);
      console.log(`✓ 已写入广告位 ${key}: ${val}`);
    }
  });

  if (args.prod) {
    content = content.replace(/DEV_MOCK_FALLBACK:\s*(true|false)/, 'DEV_MOCK_FALLBACK: false');
    console.log('✓ 已切换为正式发布模式（DEV_MOCK_FALLBACK = false）');
  } else if (args.dev) {
    content = content.replace(/DEV_MOCK_FALLBACK:\s*(true|false)/, 'DEV_MOCK_FALLBACK: true');
    console.log('✓ 已切换为开发模拟模式（DEV_MOCK_FALLBACK = true）');
  }

  fs.writeFileSync(adPath, content, 'utf8');
}

function main() {
  const args = parseArgs(process.argv);
  if (Object.keys(args).length === 0) {
    console.log('用法：node scripts/configure.js --appid=wxXXXX [--ad=adunit-XXXX] [--prod]');
    process.exit(0);
  }

  if (args.appid) {
    if (!/^wx[a-zA-Z0-9]{10,}$/.test(args.appid)) {
      console.warn(`⚠️ 提醒：AppID "${args.appid}" 看起来不是标准的 wx 开头格式，请确认无误。`);
    }
    updateAppId(args.appid);
  }

  if (args.ad || args['ad-double'] || args['ad-pin'] || args['ad-daily'] || args['ad-supply'] || args.prod || args.dev) {
    updateAdConfig(args);
  }

  console.log('\n配置完成！建议运行 npm test 复核核心引擎状态。');
}

main();
