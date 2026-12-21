# 📡 Job Radar Copilot · AI 求职雷达（Chrome / Edge 双端侧边栏插件）

<p align="left">
  <a href="https://microsoftedge.microsoft.com/addons/detail/alopfcjhfdaiohbdjmefellginlajelk" target="_blank">
    <img src="https://img.shields.io/badge/Microsoft_Edge_Add--ons-一键安装_Live-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white" alt="Microsoft Edge Add-ons" />
  </a>
</p>

> **100% 合规、零封号风险的求职者 AI 决策助手** — 坚决不做模拟点击/自动群发外挂，用 **Human-in-the-Loop（人在回路）** 架构，把最耗时的 **JD 提取 → 外包/僵尸岗避坑 → AI 简历匹配打分 → 千岗千面招呼语生成 → 本机求职漏斗** 全面自动化，把“点击发送”安全交还给你本人。

<p align="center">
  <img src="./docs/store-assets/screenshot-1-radar-1280x800.png" alt="Job Radar Copilot 岗位雷达" width="49%" />
  <img src="./docs/store-assets/screenshot-2-funnel-1280x800.png" alt="Job Radar Copilot 本机求职漏斗" width="49%" />
</p>

---

## 一、 真实痛点

1. **招聘信息噪音大**：每天在 Boss直聘 / 猎聘 / 拉勾刷几十个岗位，大量夹杂外包驻场、僵尸 HR 或技术栈错配岗位，肉眼逐字读 JD 极耗精力。
2. **自动打招呼外挂风控极高**：各类自动点击/协议群发脚本极易触发人机验证、限流甚至封禁主力求职账号。
3. **千篇一律的招呼语回复率低**：针对每个 JD 手动提炼最契合的项目亮点写开场白，重复劳动成本极高。
4. **投递记录碎片化**：岗位下架后原 JD 丢失，面试前难以回看岗位要求。

---

## 二、 核心亮点

- **Chrome / Edge 双端通吃（一套代码、同一份 `dist/`）**：基于 **WXT + Vue 3 + TypeScript + Tailwind CSS v4** 构建标准 Manifest V3 `sidePanel` 侧边栏，不污染原网页样式、不触发任何风控。
- **双引擎混合分析（Local Rule Engine + LLM Structured Output）**：
  - **整页列表雷达（`v0.2.0` 新增）**：在 Boss直聘 推荐/搜索列表页一次性只读扫描整页岗位，内置 **PUA 薪资字体解码**、0ms 本地过滤排序、**1 次请求 AI 整页批量初筛**、点击「定位」左侧高亮卡片（零自动点击）与翻页/滚屏自动刷新。
  - **0ms 本地预筛（0 Token）**：瞬间识别外包公司黑名单、驻场/OD 预警词（短词边界防误伤）、HR 活跃度分级、薪资底线校验与个人技能词命中。
  - **AI 深度诊断**：默认接入 **DeepSeek API**（兼容任意 OpenAI 格式接口），结合你的本机 Markdown 简历给出 `0~100` 匹配分、核心契合点、避坑核查建议与 **双风格（技术亮点版 / 简洁直球版）定制招呼语**，一键复制、人工确认发送。
- **亮暗双模主题切换**：默认采用极简浅色专业效率风（护眼贴合 Boss直聘/Edge），右上角一键切换极客暗夜雷达模式。
- **被动感知求职 CRM 漏斗（`v0.3.0` 新增 · 零风控闭环）**：
  - **自动收录「已打招呼」**：严格校验 `event.isTrusted === true` 被动监听你亲手点击网页原生「立即沟通」，自动将岗位与 JD 原文快照归档为 `已打招呼`（侧边栏关闭时同样在后台静默落盘）。
  - **消息页状态自动流转**：当你平时打开 Boss直聘「消息」页看回复时，只读扫描当前可见会话（零轮询、零模拟点击），自动将漏斗中对应岗位单向推进为 `沟通中` / `已约面` / `已结束`，内置 **Edge ↔ Chrome JSON 一键导出/导入**（默认剥离 API Key 保障安全）。
- **严禁静默降级（No Silent Fallback）**：内置 `AbortController` 竞态取消、429/5xx 指数退避重试与严格 JSON Schema 校验，异常直显不造假。

---

## 三、 技术架构与文档留存

| 文档 | 内容说明 |
| :--- | :--- |
| [docs/PROJECT_PLAN.md](./docs/PROJECT_PLAN.md) | 产品痛点、量化指标、技术选型、架构图、ADR 决策与数据契约 |
| [docs/AI_PROMPTS.md](./docs/AI_PROMPTS.md) | System/User Prompt 模板、Structured Output Schema 与防幻觉规则 |
| [docs/UI_PROTOTYPES.md](./docs/UI_PROTOTYPES.md) | 3 套高保真侧边栏视觉原型图对比与亮暗双模定稿记录 |
| [docs/QA_TEST_REPORT.md](./docs/QA_TEST_REPORT.md) | 自动化回归测试、生产构建与隐私脱敏扫描报告 |

---

## 四、 快速构建与 Chrome / Edge 双端加载

> 环境要求：Node.js `>= 20`

```bash
# 1. 安装依赖
npm install

# 2. 运行自动化 QA 回归测试
npm run test:qa

# 3. 构建生产包（产物位于 dist/chrome-mv3/）
npm run build
```

### 在 Microsoft Edge 中加载（推荐日常刷岗）
1. 地址栏输入 `edge://extensions/` 并打开右上角 **「开发人员模式」**。
2. 点击 **「加载解压缩的扩展」**，选择本项目构建生成的 `dist/chrome-mv3` 目录。
3. 打开 Boss直聘 / 猎聘 / 拉勾网页版，点击浏览器右上角 **Job Radar** 图标唤起侧边栏。

### 在 Google Chrome 中加载（推荐开发调试）
1. 地址栏输入 `chrome://extensions/` 并打开右上角 **「开发者模式」**。
2. 点击 **「加载已解压的扩展程序」**，选择同一个 `dist/chrome-mv3` 目录即可。

> **隐私与费用提示**：本仓库仅内置 100% 脱敏示例简历，无任何真实个人信息或明文密钥。请在插件「简历配置」页填入你自己的 Markdown 简历与 DeepSeek API Key（仅存本机浏览器 `chrome.storage.local`），并建议在 DeepSeek 控制台关闭自动扣费、开启余额预警。

---

## 五、 隐私与合规声明

- **纯本地架构（Zero Backend）**：本扩展不包含任何开发者自建后端服务器，也不收集、上报或追踪任何用户行为数据。
- **数据完全归你所有**：你的简历画像、筛选规则、投递漏斗记录及大模型 API Key（BYOK）均仅存储在你本机浏览器的 `chrome.storage.local` 中；仅在你主动点击 AI 诊断时，将当前岗位 JD 与简历发送至你自行配置的大模型官方接口（如 DeepSeek）。
- **零侵入合规原则**：仅只读解析当前可见网页 DOM 与监听真实人工点击（`event.isTrusted === true`），绝不执行模拟点击、批量群发或后台爬虫。

---

## 六、 ☕ 请作者喝杯咖啡（赛博功德殿联动）

本扩展 **100% 开源免费、无任何付费墙**。如果它刚好帮你避开了一个外包坑、或者帮你在求职季省下了大量重复劳动，欢迎顺手点一颗 **Star ⭐**，也可以前往作者的 **[🏮 赛博功德殿（求职雷达专属通道）](https://merit.l1hang.top/?from=job-radar)** 随缘 1 元放一盏长明灯、敲电子木鱼、抽每日 Offer 灵签并留名功德金榜 🙏。

---

Crafted with ✨ by **我一枪不开** ([@l1hang](https://github.com/l1hang))
