# 《聚灵弹阵》（Spirit Peg）本地开发交接指南

> 本文档用于在电脑本地桌面端无缝接手云端开发进度。新开本地对话时，只需提示 AI：**「请先阅读 `AGENTS.md` 和 `HANDOFF.md`，然后继续开发」**。

---

## 1. 本地快速开始

### 1.1 拉取最新代码
```bash
# 首次拉取
git clone https://github.com/ai18310909888-lang/WeApp_Demos.git
cd WeApp_Demos

# 已有本地仓库时同步最新改动
git pull origin master
```

### 1.2 常用命令（macOS / Windows / Linux 通用，依赖 Node.js）
```bash
# 1. 运行核心引擎全量自动化测试与压测
npm --prefix spirit-peg-miniprogram test

# 2. 修改小程序 engine/ 或 data/ 后，一键同步更新公网网页版 docs/index.html
node scripts/build_web.js

# 3. 本地浏览器直接预览网页版（任选其一）
# 方式 A：直接双击打开 docs/index.html
# 方式 B：起本地静态服务后访问 http://localhost:8080/
python3 -m http.server 8080 --directory docs
```

### 1.3 微信小程序端打开方式
- 打开**微信开发者工具** → 导入项目 → 目录选择 `WeApp_Demos/spirit-peg-miniprogram`。
- `app.json` 已开启 `"pageOrientation": "landscape"` 与 `"navigationStyle": "custom"`，请在模拟器/真机横屏模式下预览。
- 公网网页版地址（推送 `master` 后由 GitHub Pages 自动部署）：`https://ai18310909888-lang.github.io/WeApp_Demos/`

---

## 2. 项目目录与核心文件速查

```text
WeApp_Demos/
├── AGENTS.md                         # 全局工作与工程规范（简体中文、先定方案、最小改动、验证汇报）
├── HANDOFF.md                        # 本交接文档
├── scripts/
│   └── build_web.js                  # 一键同步 13 个同源核心模块 + 仙宫背景至 docs/index.html
├── docs/
│   └── index.html                    # 公网单文件网页版（GitHub Pages 入口，含内嵌精灵图与云海仙宫背景）
└── spirit-peg-miniprogram/           # 微信小程序完整源码
    ├── app.json / app.wxss           # 横屏配置 + 云海赤金仙宫全局皮肤
    ├── assets/
    │   ├── sprites/                  # 2.5D 高清去背透明角色 PNG（我方 5 兵种 + 敌方/Boss）
    │   └── ui/arena_bg.jpg           # 16:9 高清手绘「云海赤金仙宫问道台」全景场景图 (1200×675)
    ├── data/
    │   ├── units.js                  # 5 大我方兵种属性 + 专属满怒绝技配置 + 敌方/Boss 兵种表
    │   ├── pins.js                   # 5 大仙门令符（聚灵符/增威符/天机锁/引雷符/护脉符）
    │   ├── captains.js               # 3 位护法长老（玄月/紫霄/镇岳）主动神通与被动光环
    │   ├── levels.js                 # 三章 15 关主线（第 3 关起线性难度卡点）
    │   ├── modes.js                  # 无尽镇妖塔 + 残局破阵 5 局 + 肉鸽顿悟词条
    │   └── daily.js                  # 每日天劫确定性种子配置
    ├── engine/
    │   ├── physics.js                # BaguaDivinationEngine：五行起卦·三印连携核心（替代旧弹珠盘）
    │   ├── battle.js                 # AutoBattleEngine：兵团自动推线、5 大兵种满怒技、Boss 预警红圈
    │   ├── controller.js             # GameController：战局状态机、点击闪避映射、仙门 0% 即时判负
    │   ├── renderer.js               # GameRenderer：100% 全屏铺满仙宫 + 1:1 防拉伸角色 + lighter 电影特效
    │   ├── sprites.js                # 跨端精灵与 UI 背景资源管理器
    │   └── prng.js                   # 确定性伪随机数生成器
    ├── pages/
    │   ├── home/                     # 横版双栏主殿（左：护法/三大历练；右：三章 15 关）
    │   ├── battle/                   # 100% 全屏横版战斗页 + 顶/底轻透悬浮 HUD（含五行三印起卦台）
    │   ├── upgrade/                  # 横版宗门修炼（兵营演武 / 仙门令符 / 护法长老）
    │   └── daily/                    # 横版每日天劫排位与演武练习
    ├── services/                     # storage.js / ad.js / audio.js / share.js
    └── tests/verify_engine.js        # 全量离线自动化验证脚本
```

---

## 3. 核心玩法与视觉架构（当前已稳定上线）

### 3.1 核心玩法：「五行起卦 · 三印连携」
- 已彻底取消旧版占屏过大的弹珠盘，改为底部超薄轻透悬浮的**五行三印起卦台**：
  - 3 枚可点击锁定的五行仙印（最多同时锁 2 枚，专博高倍连携）；
  - 开局 2 卦，战斗中每 5 秒自动充能回复 1 卦（上限 4 卦）；
  - 连携倍率：**五行散阵（1.3×）** / **阴阳合璧（2.8×）** / **天命三连（6.2× 金冠仙尊满怒降世）**；
  - 5 大仙门令符点击激活加持下一卦：聚灵符（双倍召唤）、增威符（属性增幅）、天机锁（锁印增幅）、引雷符（九霄天雷破阵）、护脉符（金盾护体）。
- **5 大我方兵种专属满怒技能**（单位血条下方显示金色怒气条，Lv.3 强化 +25%，高倍精锐开场满怒）：
  - 青云剑修：**御剑穿心**（穿透月牙剑气波）
  - 灵羽箭修：**三星连珠**（三箭齐发连射）
  - 玄甲重傀：**震岳金身**（范围震荡 + 金盾护体）
  - 紫霄雷修：**九霄链雷**（多目标弹射紫金闪电链）
  - 金丹真传：**青莲护脉**（八瓣翠金青莲法阵群体回血 + 加速）

### 3.2 画面、全屏铺满与特效规范
- **0 黑边全屏铺满**：战斗页画布为 `100vw × 100dvh`（小程序 `100vw × 100vh`），顶栏与底部起卦台均为半透明毛玻璃悬浮层，兼容 20:9 手机横屏（如 `896×414`）与 16:9 桌面横屏（`1200×675`）。
- **汉白玉广场精准映射与 1:1 防拉伸**：
  - `renderer.js` 中 `GROUND_TOP..GROUND_BOTTOM (72..304)` 精准映射到视口高度 `53%–95%`（所有角色稳稳踩在高清仙宫图汉白玉栏杆内侧广场，不踩栏杆）；
  - `controller.js` 中 `handleCanvasTap` 使用完全一致的 Y 轴逆变换，确保点击 Boss 红圈闪避精准无偏；
  - 角色、残影、血条/怒气条、金冠、刀光、弹道、火花与伤害飘字均通过 `_charAspectCompX` 与 `_charBoostScale` 在 1:1 屏幕等比空间内绘制，超宽屏绝不拉扁。
- **电影级 `lighter` 高光特效**：天降三层通天光柱、三层霓虹月牙剑气、十字耀斑星爆、彗星流光弹道、分叉九霄天雷与旋转翠金八瓣青莲阵。

---

## 4. 已定产品与工程红线（后续迭代请严格遵守）

1. **仙门 0% 即时结束**：战斗中一旦我方场上兵力归零（`allyUnits.length === 0`）且无正在落地的起卦旋转（`!divination.spinning`），立即判定战败弹出结算/复活弹窗，绝不让玩家干等妖兽慢慢啃完护阵。
2. **双端同步工作流**：所有玩法/数值/渲染改动优先修改 `spirit-peg-miniprogram/`，完成后必须运行：
   - `npm --prefix spirit-peg-miniprogram test`（确认全量通过）
   - `node scripts/build_web.js`（同步至 `docs/index.html` 并做语法与禁词检查）
3. **2.5D 高清美术一致性**：保留 2.5D 高清透明精灵角色、自然踏步走位、受击高光轮廓（禁止出现白方块）、平滑倒地姿态（禁止 360° 转圈）。
4. **数值梯度与变现闭环**：保持第 1–2 关爽快通关、第 3 关起形成线性卡点，保留 5 大激励视频场景（仙法+35%、天命必三连、残局天机秘籍、顿悟三选一全拿、三连复活翻盘）。
5. **网页版禁用词**：`docs/index.html` 中严禁出现「网页试玩版」「全服同题」「公平同题」「模拟激励视频（开发模式）」「100% 复用微信小程序」及开发态注释（`scripts/build_web.js` 已内置自动拦截）。

---

## 5. 本地桌面端新开对话推荐开场白

直接在桌面端新建本地对话框并发送：

> 请先阅读根目录的 `AGENTS.md` 和 `HANDOFF.md` 了解《聚灵弹阵》当前完整进度与规范。接下来我想继续优化：【在这里写你的新需求】
