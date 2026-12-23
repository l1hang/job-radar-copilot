# 🧪 Job Radar Copilot · QA 测试与发版门禁报告

> **版本**：`v0.3.0`  
> **测试日期**：`2026-12-21`  
> **测试环境**：macOS · Node `v20.19.0` · WXT `0.19.29` · Vite `6.4.6` · Vitest `3.2.7`  
> **测试结论**：✅ **全部通过（19/19 自动化回归 + TS 零报错 + 生产包构建通过 + 隐私扫描 0 泄露）**

---

## 一、 自动化回归测试结果（`npm run test:qa`）

| 测试套件 | 用例数 | 状态 | 核心覆盖范围 |
| :--- | :---: | :---: | :--- |
| `tests/ruleEngine.test.ts` | 7 | ✅ 通过 | K/万薪资解析与日薪排除、HR 活跃度分级、高质量自研岗识别、外包黑名单 + 驻场预警、短词 `OD` 边界防误伤、薪资底线提醒、整页列表本地初筛与优先级排序 |
| `tests/llmClient.test.ts` | 4 | ✅ 通过 | Markdown Fence JSON 剥离解析、非法 JSON/越界分数严格拦截（No Silent Fallback）、缺失 API Key 明确提示、401 鉴权失败立即中止不盲目重试 |
| `tests/adapters.test.ts` | 4 | ✅ 通过 | Boss直聘/猎聘/拉勾 URL 站点识别、岗位稳定去重 ID 生成、JSON 备份默认剥离 API Key 与导入还原校验、Boss直聘 PUA 薪资字体解码（`U+E031~U+E03A -> 0~9`） |
| `tests/funnelSync.test.ts` | 4 | ✅ 通过 | 真实点击「立即沟通 / 继续沟通 / 更换沟通岗位确认」自动收录为 `greeted`（幂等去重与防倒退）、聊天页信号分类（`interviewing > rejected > chatting`）、聊天页批量状态同步与已归档保护 |
| **合计** | **19** | **✅ 100% 通过** | **全绿通过** |

---

## 二、 构建与静态质量检查

| 检查项 | 命令 | 结果 | 备注 |
| :--- | :--- | :---: | :--- |
| TypeScript 严格类型检查 | `npm run typecheck` (`vue-tsc --noEmit`) | ✅ 0 错误 | 启用 `strict: true`、`noUnusedLocals`、`noUnusedParameters` |
| 生产包构建（Chrome/Edge 通用） | `npm run build` (`wxt build`) | ✅ 通过 | 产物 `dist/chrome-mv3/` 总大小 **157.75 kB**，所有图标/样式本地打包，零海外 CDN |
| MV3 Manifest 核验 | 检查 `dist/chrome-mv3/manifest.json` | ✅ 通过 | 包含标准 `side_panel`、`icons (16/32/48/128)`、`background.service_worker` 与只读 `content_scripts` |

---

## 三、 隐私安全与合规红线核查（P0）

- [x] 全仓扫描（排除 `node_modules` / `dist` / `.wxt`）：无真实手机号、无真实邮箱、无真实姓名、无明文 `sk-` API Key（结果：`PRIVACY_SCAN_CLEAN`）。
- [x] 仓库内置简历为 100% 虚构脱敏示例（`DEFAULT_SAMPLE_RESUME`）。
- [x] `content.ts` 与 `adapters/*` 全程只读 DOM，零自动点击、零平台私密协议调用，符合 Human-in-the-Loop 零封号红线。
- [x] 根目录未提交 `.nvmrc`，`.gitignore` 已屏蔽 `.env*`、`dist/`、`.wxt/` 与 `node_modules/`。
- [x] `package.json`、`entrypoints/sidepanel/index.html`、`README.md` 均包含统一作者标识：`我一枪不开 (l1hang)`。

---

## 四、 `v0.2.0` 实机迭代升级与缺陷复盘

### 4.1 功能升级记录
- **`v0.2.0` · 新增「本页列表雷达（整页初筛）」**：无需逐个点开左侧岗位，打开 Boss直聘 推荐/搜索页即可一次性只读扫描当前页全部可见岗位卡片；内置「仅看达标岗」开关、**1 次请求「AI 整页批量初筛」**、点击「定位」平滑滚动高亮原网页卡片（零自动点击），并支持翻页/滚屏/切换顶部职位 Tab 自动刷新。
- **`v0.3.0` · 被动感知零风控求职 CRM 闭环**：
  - 捕获阶段被动监听用户亲手点击（严格校验 `event.isTrusted === true`）网页原生「立即沟通」按钮 → 自动收录岗位与 JD 快照到漏斗并设为 `已打招呼`（即使侧边栏关闭，Background Service Worker 也会静默落盘）；
  - 当用户自行打开 Boss直聘「消息」页（`/web/geek/chat`）时，纯只读扫描当前可见会话列表与聊天窗口（零后台轮询、零模拟点击），自动将漏斗中对应岗位单向推进至 `沟通中` / `已约面` / `已结束`（绝不倒退或覆写已归档），侧边栏实时 Toast 提示。

### 4.2 实机缺陷复盘（同步归档至全局总档案 `BUG-005` / `BUG-006`）
- **`BUG-005`（Boss直聘 PUA 薪资乱码）**：
  - 现象：Edge 实机测试 Boss直聘 推荐页时，薪资显示为豆腐块乱码（`▒▒-▒▒K·▒▒薪`），导致薪资底线失效。
  - 修复：在 `src/core/adapters/boss.ts` 实现 `decodeBossSalary()`（`U+E031~U+E03A -> 0~9`）并固化回归测试。
- **`BUG-006`（聊天页 HR 婉拒“不太合适”未自动归类为「已结束」）**：
  - 现象：Boss直聘 消息页 HR 回复“不好意思，不太合适哦”，漏斗仍停留在「已打招呼」。
  - 根因：① 婉拒正则漏掉“不太合适”等礼貌变体；② 聊天右侧 `.top-info` 与 `.position-content` 为兄弟节点导致漏抓岗位名；③ 需区分对方 `.item-friend` 气泡与我方 `[送达]` 消息。
  - 修复（`v0.3.4`）：扩充 `CHAT_REJECT_REGEX`（覆盖 19 类常见婉拒词）、以 `.chat-conversation` 整块容器提取并优先读取 `.item-friend` 对方消息、过滤我方 `[送达]/[已读]` 误判，并在 `tests/funnelSync.test.ts` 固化回归用例。

---

- **`v0.4.0` · 多平台独立模式与猎聘全场景实机重构（2026-12-23）**：
  - **多平台分仓隔离架构**：新增 `src/core/siteConfig.ts` 定义 `Boss直聘模式` / `猎聘模式` / `拉勾模式`，侧边栏顶部实时显示当前平台徽章并监听标签页切换/加载自动刷新；投递漏斗按 `source` 分仓隔离（默认锁定当前浏览平台，支持切「全部汇总」），`upsertGreetedJob` 与 `applyChatSyncSignals` 均按平台严格隔离，彻底杜绝跨平台数据串台。
  - **猎聘实机 DOM 精准适配**：基于实机探查重构 `src/core/adapters/liepin.ts`（适配 `.jobCardPcContainer`、`.jobTitleBox`、`[data-nick="job-detail-company-info"] .companyName` 及独立详情页 `section.job-apply-container` / `section.recruiter-container` / `section.job-intro-container`），修复标题混入薪资经验、公司名显示“未知公司”与城市截断为 `【` 的问题；新增列表卡片直接点击「聊一聊 / 继续聊」收录与猎聘「我的沟通」抽屉只读状态同步（`src/core/adapters/liepinChat.ts`）；点击猎聘卡片新开标签页时侧边栏自动切到「当前岗位」精析。
  - **回归门禁**：`npm run typecheck` 0 错误，`npm run test:qa` **21/21 全部通过**，`npm run zip` 生成 `dist/job-radar-copilot-0.4.0-chrome.zip`（78.34 kB）。

Crafted with ✨ by **我一枪不开** ([@l1hang](https://github.com/l1hang))
