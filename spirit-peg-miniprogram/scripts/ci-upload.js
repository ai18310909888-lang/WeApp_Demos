/**
 * 微信官方 miniprogram-ci 一键预览/上传脚本
 *
 * 前置步骤（仅需操作一次）：
 * 1. 登录微信公众平台 -> 开发管理 -> 开发设置 -> 小程序代码上传 -> 生成「小程序代码上传密钥」并下载。
 * 2. 将密钥文件重命名为 `private.<你的AppID>.key` 放到本目录根路径（已加入 .gitignore，不会泄露）。
 * 3. 在同一页面配置 IP 白名单（或临时关闭白名单）。
 * 4. 在本目录执行 `npm install`，随后即可：
 *    - 生成真机扫码预览二维码：npm run preview
 *    - 直接上传新版本到微信后台：npm run upload -- --ver=1.0.1 --desc="接入激励视频广告"
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { mode: 'upload', ver: '1.0.0', desc: '聚灵弹阵版本更新' };
  argv.slice(2).forEach((item) => {
    if (item.startsWith('--') && item.includes('=')) {
      const idx = item.indexOf('=');
      args[item.slice(2, idx)] = item.slice(idx + 1).trim();
    }
  });
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const projectConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8'));
  const appid = projectConfig.appid;

  if (!appid || appid === 'touristappid') {
    console.error('❌ 请先配置真实 AppID：运行 node scripts/configure.js --appid=wx你的AppID');
    process.exit(1);
  }

  const keyPath = path.join(ROOT, `private.${appid}.key`);
  if (!fs.existsSync(keyPath)) {
    console.error(`❌ 未找到上传密钥文件：${keyPath}`);
    console.error('请在微信公众平台「开发管理 -> 开发设置 -> 小程序代码上传」下载密钥并放到项目根目录。');
    process.exit(1);
  }

  let ci;
  try {
    ci = require('miniprogram-ci');
  } catch (e) {
    console.error('❌ 尚未安装 miniprogram-ci，请先在项目目录执行：npm install');
    process.exit(1);
  }

  const project = new ci.Project({
    appid,
    type: 'miniProgram',
    projectPath: ROOT,
    privateKeyPath: keyPath,
    ignores: [
      'node_modules/**/*',
      'tests/**/*',
      'scripts/**/*',
      '*.key',
      'README.md',
      'LAUNCH_CHECKLIST.md',
      'package.json',
      'package-lock.json',
      'preview-qr.jpg'
    ]
  });

  const setting = {
    es6: true,
    es7: true,
    minify: true,
    minifyJS: true,
    minifyWXML: true,
    minifyWXSS: true
  };

  if (args.mode === 'preview') {
    const qrPath = path.join(ROOT, 'preview-qr.jpg');
    console.log(`正在为 ${appid} 生成真机预览二维码...`);
    await ci.preview({
      project,
      desc: args.desc,
      setting,
      qrcodeFormat: 'image',
      qrcodeOutputDest: qrPath,
      onProgressUpdate: () => {}
    });
    console.log(`✓ 预览二维码已生成：${qrPath}（用微信扫码即可真机体验）`);
  } else {
    console.log(`正在上传 ${appid} 版本 v${args.ver} ...`);
    await ci.upload({
      project,
      version: args.ver,
      desc: args.desc,
      setting,
      onProgressUpdate: () => {}
    });
    console.log(`✓ 上传成功！请到微信公众平台「版本管理」将 v${args.ver} 提交审核。`);
  }
}

main().catch((err) => {
  console.error('❌ 上传/预览失败:', err);
  process.exit(1);
});
